export type Lecture = {
  id: string;
  source: "drive" | "youtube";
  driveFileId: string;
  youtubeVideoId: string | null;
  module: string;
  title: string;
  orderIdx: number;
  durationS: number | null;
  sizeBytes: number | null;
  seen: boolean;
  note: string;
  positionS: number;
  /** Written on this device, not yet confirmed by the server. */
  unsynced: boolean;
};

export type Project = {
  id: string;
  name: string;
  orderIdx: number;
  source: "drive" | "youtube";
  driveFolderId?: string;
  goalDate?: string | null;
  youtubePlaylistId?: string;
  channelTitle?: string;
};

export type Module = {
  name: string;
  lectures: Lecture[];
  seenCount: number;
};

export type ScanResult = {
  projectId: string;
  lectures: number;
  modules: number;
  added: number;
  updated: number;
  orphaned: number;
  missingDuration: number;
};

export type DriveFolder = { id: string; name: string };

export type DraftCard = { q: string; a: string };

export type DueCard = {
  id: string;
  projectId: string;
  lectureId: string;
  module: string;
  q: string;
  a: string;
  due: string;
  isNew: boolean;
  isLeech: boolean;
  lapses: number;
};

export type DueQueue = {
  cards: DueCard[];
  newRemaining: number;
  reviewsRemaining: number;
  newDue: number;
  reviewsDue: number;
};

export type GradeResult = {
  score: number;
  verdict: string;
  missing: string;
  correction: string;
  reference: string;
  nextDue: string;
  intervalDays: number;
  isLeech: boolean;
};

export type ModelUsage = {
  model: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  inputUsdPerMTok: number | null;
  outputUsdPerMTok: number | null;
  inputUsd: number;
  outputUsd: number;
  totalUsd: number;
  note: string;
};

export type Usage = {
  month: string;
  models: ModelUsage[];
  claudeUsd: number;
  stream: { bytes: number; requests: number; usdPerGb: number; usd: number };
  scan: { runs: number; lectures: number };
  totalUsd: number;
  anthropic?: {
    available: boolean;
    reason?: string;
    since?: string;
    usd?: number;
    scope?: string;
  };
  freeTier: Record<string, number>;
  prices: Record<string, { inputUsdPerMTok: number; outputUsdPerMTok: number; note: string }>;
};

export type YouTubePlaylist = {
  playlistId: string;
  title: string;
  itemCount: number;
  channelTitle: string;
};

export type YouTubePreview = {
  playlistId: string;
  title: string;
  channelTitle: string;
  videos: { videoId: string; title: string; durationS: number | null }[];
  skipped: number;
  totalDurationS: number;
  looksReversed: boolean;
};

export type Card = {
  id: string;
  lectureId: string;
  module: string;
  due: string;
  interval: number;
  ease: number;
  lapses: number;
  reps: number;
};

export type Review = {
  id: string;
  projectId: string;
  lectureId: string;
  module: string;
  grade: number;
  wasNew: boolean;
  answeredAt: Date;
};

export type DocLink = {
  id: string;
  url: string;
  label: string;
  cardCount: number;
  chars: number;
  approxTokens: number;
};

export type Chapter = { title: string; url: string };

export type GapTopic = {
  topic: string;
  sourceSection: string;
  coverage: "covered" | "partial" | "missing";
  lectures: string[];
  importance: "core" | "useful" | "edge";
  why: string;
};

export type GapMap = {
  summary: string;
  topics: GapTopic[];
  lectureCount?: number;
  documentCount?: number;
};
