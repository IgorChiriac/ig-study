import {
  Alert,
  Anchor,
  Badge,
  Button,
  Container,
  Grid,
  Group,
  Loader,
  Paper,
  Stack,
  Switch,
  Text,
  Textarea,
  Title,
  Tooltip,
} from "@mantine/core";
import { useLocalStorage } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import {
  IconChevronLeft,
  IconChevronRight,
  IconCircleCheck,
  IconMaximize,
  IconMinimize,
  IconPlayerPlayFilled,
} from "@tabler/icons-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router-dom";

import { CardDrafts } from "../components/CardDrafts";
import { DrivePlayer, type DrivePlayerHandle } from "../components/DrivePlayer";
import { supportsElementFullscreen, useElementFullscreen } from "../components/fullscreen";
import { YouTubePlayer } from "../components/YouTubePlayer";
import { savePosition, saveNote, setSeen, watchLectures } from "../store";
import type { Lecture as LectureDoc } from "../types";

type Ctx = { uid: string };

const NOTE_DEBOUNCE_MS = 2000;
const FRESH_TIMEOUT_MS = 3000;

/**
 * Seconds between a lecture ending and the next one starting.
 *
 * Long enough to cancel without hurrying, short enough not to feel broken. It
 * is deliberately *not* zero: this app's loop is watch → write the note →
 * generate cards, and auto-advance works against that loop unless there's a
 * moment to stop. Same tension `decisions.md` §2 records about the iframe
 * fallback, which is why the whole feature is opt-in.
 */
const AUTO_ADVANCE_S = 6;

export function Lecture() {
  const { uid } = useOutletContext<Ctx>();
  const { projectId = "", lectureId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [lectures, setLectures] = useState<LectureDoc[] | null>(null);
  const [note, setNote] = useState("");
  const [dirty, setDirty] = useState(false);
  const [fresh, setFresh] = useState(() => !navigator.onLine);
  const [countdown, setCountdown] = useState<number | null>(null);

  const [autoAdvance, setAutoAdvance] = useLocalStorage({
    key: "ig-study:auto-advance",
    defaultValue: false,
  });

  // The edit not yet handed to Firestore. It carries its own lecture id, so a
  // late flush can only ever write to the lecture the text was typed on.
  const draftRef = useRef<{ lectureId: string; note: string } | null>(null);
  const draftTimerRef = useRef<number | undefined>(undefined);
  const lectureIdRef = useRef(lectureId);
  lectureIdRef.current = lectureId;
  const playerRef = useRef<DrivePlayerHandle>(null);
  const stage = useElementFullscreen<HTMLDivElement>();
  // Engine capability, fixed for the life of the tab.
  const [elementFullscreen] = useState(supportsElementFullscreen);

  // Set by auto-advance when it navigates here. Router state survives
  // re-renders, so the player reads it once into a ref of its own.
  const autoPlay = (location.state as { autoplay?: boolean } | null)?.autoplay === true;

  // The first snapshot can come from the on-device cache, and the players read
  // their resume point exactly once. Hold them until the server has answered,
  // or phone-then-laptop resumes from wherever the laptop was last time. The
  // timeout is for a connection that claims to be up and isn't.
  useEffect(() => {
    const timer = window.setTimeout(() => setFresh(true), FRESH_TIMEOUT_MS);
    const stop = watchLectures(uid, projectId, (list, fromCache) => {
      setLectures(list);
      if (!fromCache) setFresh(true);
    });
    return () => {
      window.clearTimeout(timer);
      stop();
    };
  }, [uid, projectId]);

  const lecture = lectures?.find((entry) => entry.id === lectureId) ?? null;
  const index = lectures?.findIndex((entry) => entry.id === lectureId) ?? -1;
  const previous = index > 0 ? lectures?.[index - 1] : undefined;
  const next = index >= 0 && lectures ? lectures[index + 1] : undefined;

  const flushNote = useCallback(() => {
    window.clearTimeout(draftTimerRef.current);
    const draft = draftRef.current;
    if (!draft) return;
    draftRef.current = null;
    setDirty(false);
    // Resolves only once the server has it, which offline is never. The local
    // write has already happened by then, so nothing waits on this.
    saveNote(uid, projectId, draft.lectureId, draft.note).catch((exc: unknown) => {
      // A refused write is rolled back locally, which would pull the text out
      // of the editor too. Put it back unless something newer was typed.
      if (lectureIdRef.current === draft.lectureId && !draftRef.current) {
        draftRef.current = draft;
        setNote(draft.note);
        setDirty(true);
      }
      notifications.show({
        title: "Note not saved",
        message: exc instanceof Error ? exc.message : String(exc),
        color: "red",
        autoClose: false,
      });
    });
  }, [uid, projectId]);

  const editNote = (text: string) => {
    setNote(text);
    setDirty(true);
    draftRef.current = { lectureId, note: text };
    window.clearTimeout(draftTimerRef.current);
    draftTimerRef.current = window.setTimeout(flushNote, NOTE_DEBOUNCE_MS);
  };

  // The route element is not keyed, so moving between lectures updates the
  // params without remounting this page. The cleanup saves whatever was typed
  // in the last two seconds, both on that move and on leaving the page.
  useEffect(() => {
    setCountdown(null);
    return flushNote;
  }, [lectureId, flushNote]);

  // Locking the phone or switching apps fires neither an unmount nor the
  // debounce: the timer is frozen with the page, and may never thaw.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushNote();
    };
    window.addEventListener("pagehide", flushNote);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flushNote);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [flushNote]);

  // Follow the stored note unless there is an unsaved edit on top of it. The
  // first value may be a stale cached one with the real note arriving a moment
  // later; latching the first would then overwrite the newer note on save.
  const storedNote = lecture?.note;
  useEffect(() => {
    if (storedNote !== undefined && !draftRef.current) setNote(storedNote);
  }, [storedNote, lectureId]);

  const goNext = (autoplay: boolean) => {
    if (!next) return;
    setCountdown(null);
    navigate(`/c/${projectId}/${next.id}`, { state: { autoplay } });
  };

  // One timer per tick rather than one interval, so cancelling is just
  // clearing state and there is nothing left running behind it.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      goNext(true);
      return;
    }
    const timer = setTimeout(() => setCountdown((value) => (value ?? 1) - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);

  const handleEnded = () => {
    if (lecture && !lecture.seen) void setSeen(uid, projectId, lectureId, true);
    if (autoAdvance && next) setCountdown(AUTO_ADVANCE_S);
  };

  const toggleFullscreen = () => {
    // Blink and desktop WebKit: the whole stage goes fullscreen, notes and all.
    if (elementFullscreen) {
      stage.toggle();
      return;
    }
    // iPhone: only a <video> can. Drive gets the native player; the YouTube
    // iframe is cross-origin, so its own control is the only route in — which
    // is why the button is disabled for it rather than lying.
    playerRef.current?.enterNativeFullscreen();
  };

  if (lectures === null) {
    return (
      <Group justify="center" py="xl">
        <Loader />
      </Group>
    );
  }

  if (!lecture) {
    return (
      <Container size="md" py="md">
        <Alert color="red">That lecture is not in this course.</Alert>
      </Container>
    );
  }

  const isYouTube = lecture.source === "youtube" && lecture.youtubeVideoId;
  // "On this device" is the honest offline state: safe to close, not yet synced.
  const syncState = dirty
    ? { label: "saving…", color: "yellow" }
    : lecture.unsynced
      ? { label: "on this device", color: "blue" }
      : { label: "saved", color: "teal" };
  const canFullscreen = elementFullscreen || !isYouTube;

  return (
    <Container size="xl" py="md">
      <Anchor
        component={Link}
        to={`/c/${projectId}`}
        size="sm"
        mb="xs"
        style={{ display: "inline-block" }}
      >
        <Group gap={4}>
          <IconChevronLeft size={14} />
          {lecture.module || "Course"}
        </Group>
      </Anchor>

      <div ref={stage.ref} className="lecture-stage">
        <Grid gutter="lg">
          <Grid.Col span={{ base: 12, md: 7 }}>
            <Stack gap="sm">
              <Paper withBorder radius="md" style={{ overflow: "hidden" }}>
                {!fresh ? (
                  <Group justify="center" py="xl">
                    <Loader size="sm" />
                  </Group>
                ) : isYouTube ? (
                  <YouTubePlayer
                    key={lecture.id}
                    videoId={lecture.youtubeVideoId as string}
                    startAt={lecture.positionS}
                    autoPlay={autoPlay}
                    onPosition={(seconds) =>
                      void savePosition(uid, projectId, lectureId, seconds)
                    }
                    onEnded={handleEnded}
                  />
                ) : (
                  <DrivePlayer
                    key={lecture.id}
                    ref={playerRef}
                    lectureId={lectureId}
                    startAt={lecture.positionS}
                    autoPlay={autoPlay}
                    onPosition={(seconds) =>
                      void savePosition(uid, projectId, lectureId, seconds)
                    }
                    onEnded={handleEnded}
                  />
                )}
              </Paper>

              {countdown !== null && next && (
                <Alert color="violet" p="xs" radius="md">
                  <Group justify="space-between" wrap="nowrap" gap="xs">
                    <Text size="sm" lineClamp={1}>
                      Next in {countdown}s — {next.title}
                    </Text>
                    <Group gap="xs" wrap="nowrap">
                      <Button
                        size="compact-xs"
                        leftSection={<IconPlayerPlayFilled size={12} />}
                        onClick={() => goNext(true)}
                      >
                        Now
                      </Button>
                      <Button
                        size="compact-xs"
                        variant="default"
                        onClick={() => setCountdown(null)}
                      >
                        Stay
                      </Button>
                    </Group>
                  </Group>
                </Alert>
              )}

              <Group justify="space-between" wrap="nowrap">
                <Button
                  variant="default"
                  size="xs"
                  disabled={!previous}
                  leftSection={<IconChevronLeft size={14} />}
                  onClick={() => previous && navigate(`/c/${projectId}/${previous.id}`)}
                >
                  Prev
                </Button>
                <Button
                  size="xs"
                  variant={lecture.seen ? "light" : "filled"}
                  color={lecture.seen ? "teal" : "violet"}
                  leftSection={<IconCircleCheck size={16} />}
                  onClick={() => void setSeen(uid, projectId, lectureId, !lecture.seen)}
                >
                  {lecture.seen ? "Seen" : "Mark seen"}
                </Button>
                <Tooltip
                  label="Use the player's own fullscreen control on iPhone"
                  disabled={canFullscreen}
                  events={{ hover: true, focus: true, touch: true }}
                >
                  <Button
                    variant="default"
                    size="xs"
                    disabled={!canFullscreen}
                    leftSection={
                      stage.active ? <IconMinimize size={14} /> : <IconMaximize size={14} />
                    }
                    onClick={toggleFullscreen}
                  >
                    {stage.active ? "Exit" : "Fullscreen"}
                  </Button>
                </Tooltip>
                <Button
                  variant="default"
                  size="xs"
                  disabled={!next}
                  rightSection={<IconChevronRight size={14} />}
                  onClick={() => goNext(false)}
                >
                  Next
                </Button>
              </Group>

              <Group justify="space-between" wrap="nowrap">
                <Title order={4}>{lecture.title}</Title>
                <Switch
                  size="xs"
                  label="Auto-play next"
                  checked={autoAdvance}
                  onChange={(event) => setAutoAdvance(event.currentTarget.checked)}
                  styles={{ label: { whiteSpace: "nowrap" } }}
                />
              </Group>
            </Stack>
          </Grid.Col>

          <Grid.Col span={{ base: 12, md: 5 }}>
            <Stack gap="xs">
              <Group justify="space-between">
                <Group gap="xs">
                  <Text fw={600} size="sm">
                    Your notes
                  </Text>
                  <CardDrafts
                    lectureId={lectureId}
                    projectId={projectId}
                    hasNote={note.trim().length > 20}
                    onBeforeGenerate={flushNote}
                    onSaved={() => undefined}
                  />
                </Group>
                <Badge size="xs" variant="light" color={syncState.color}>
                  {syncState.label}
                </Badge>
              </Group>
              <Textarea
                value={note}
                onChange={(event) => editNote(event.currentTarget.value)}
                placeholder="What did you actually understand? Write it in your own words — this is what the cards get made from."
                autosize
                minRows={14}
                maxRows={30}
              />
              <Text size="xs" c="dimmed">
                Saves automatically, and works offline: it syncs when you reconnect. Write at least a couple of sentences
                before generating cards — they can only be as good as the note.
              </Text>
            </Stack>
          </Grid.Col>
        </Grid>
      </div>
    </Container>
  );
}
