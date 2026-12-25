import { Button, Group, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { registerSW } from "virtual:pwa-register";

const UPDATE_CHECK_MS = 60 * 60 * 1000;

/** Make the app open without a connection, and say so when a new version is ready. */
export function registerOffline() {
  const applyUpdate = registerSW({
    onNeedRefresh() {
      notifications.show({
        id: "app-update",
        title: "New version ready",
        autoClose: false,
        message: (
          <Group justify="space-between">
            <Text size="sm">Reload when you're at a good stopping point.</Text>
            <Button size="compact-xs" onClick={() => void applyUpdate()}>
              Reload
            </Button>
          </Group>
        ),
      });
    },
    onRegisteredSW(_url, registration) {
      // An installed app can stay open for days without ever navigating.
      if (registration) {
        window.setInterval(() => {
          if (navigator.onLine) registration.update().catch(() => undefined);
        }, UPDATE_CHECK_MS);
      }
    },
  });

  // Ask the browser not to evict notes that haven't synced yet. It may refuse,
  // and there is nothing useful to do about that.
  navigator.storage?.persist?.().catch(() => undefined);
}
