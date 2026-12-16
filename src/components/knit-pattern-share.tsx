"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { KnitPatternAdd } from "@/components/knit-pattern-add";
import { useLanguage } from "@/components/language-provider";
import { sayIn } from "@/lib/copy/say";
import { KNIT_PATTERN } from "@/lib/copy/knitting";

/** The cache and key `public/sw.js` keeps a shared file under. Spelled the same there. */
const SHARED = "homehub-shared-v1";
const SHARED_KEY = "https://homehub.internal/__shared-pattern";

/**
 * Takes the file the service worker kept from the share menu and opens the add sheet on
 * it. The file is taken out of the cache as it is read, so a reload does not offer it
 * twice; one that never arrived leaves the picker as the way in.
 */
export function KnitPatternShare({ projects, missed }: { projects: { id: string; name: string }[]; missed: boolean }) {
  const say = sayIn(useLanguage());
  const [file, setFile] = useState<File | null | undefined>(undefined);

  useEffect(() => {
    (async () => {
      try {
        const cache = await caches.open(SHARED);
        const response = await cache.match(SHARED_KEY);
        if (!response) return setFile(null);
        const name = decodeURIComponent(response.headers.get("x-file-name") ?? "pattern.pdf");
        const blob = await response.blob();
        await cache.delete(SHARED_KEY);
        setFile(new File([blob], name, { type: blob.type || "application/pdf" }));
      } catch {
        setFile(null);
      }
    })();
  }, []);

  if (file === undefined) return null;
  return (
    <Card className="space-y-3">
      <p className="text-sm text-slate-600">{file ? say(KNIT_PATTERN.received) : missed ? say(KNIT_PATTERN.missed) : say(KNIT_PATTERN.pickHint)}</p>
      <KnitPatternAdd projects={projects} trigger="button" initialFile={file} startOpen={Boolean(file)} />
    </Card>
  );
}
