"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Modal, ModalBody, ModalFooter } from "@/components/modal";
import { Button, Input, Label } from "@/components/ui";
import { CreateFab } from "@/components/create-button";
import { Chip } from "@/components/pantry-row";
import { useLanguage } from "@/components/language-provider";
import { sayIn } from "@/lib/copy/say";
import { KNIT_PATTERN } from "@/lib/copy/knitting";
import { formatBytes, nameFromFile, type PatternYarn } from "@/lib/knit-pattern";
import { KnitPatternYarns } from "@/components/knit-pattern-yarns";
import { uploadPattern } from "@/lib/knit-pattern-upload";

type Project = { id: string; name: string };

/**
 * Adds a PDF as a pattern: the file (chosen here, or handed over by the phone's share
 * menu), its name, and optionally the project it is for. The upload goes in parts with
 * its progress on the Save button, and the sheet stays open until every part is in.
 *
 * "Choose a PDF" is a plain file input: on an iPhone it opens Files (Downloads
 * included), on Android the file picker — the one way in that works on both, since an
 * iPhone's home-screen app cannot be a share target.
 */
export function KnitPatternAdd({
  projects,
  projectId,
  trigger,
  initialFile,
  startOpen = false,
  afterSave,
}: {
  projects: Project[];
  /** Fixed: the sheet was opened from this project, so it is not asked. */
  projectId?: string;
  trigger: "fab" | "button" | "none";
  initialFile?: File | null;
  startOpen?: boolean;
  /** Where to go once saved; by default the pattern itself, or the project it went on. */
  afterSave?: (id: string, projectId: string | null) => string;
}) {
  const language = useLanguage();
  const say = sayIn(language);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(startOpen);
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [name, setName] = useState(initialFile ? nameFromFile(initialFile.name) : "");
  const [yarns, setYarns] = useState<PatternYarn[]>([]);
  /** Remounts the yarn rows empty after a save, since they keep their own rows. */
  const [round, setRound] = useState(0);
  const [forProject, setForProject] = useState<string>(projectId ?? "");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const choose = (chosen: File | undefined) => {
    if (!chosen) return;
    setFile(chosen);
    setError(null);
    setName((current) => current || nameFromFile(chosen.name));
  };

  const openSheet = () => {
    setOpen(true);
    setError(null);
    // With no file yet, the picker is what the press was for.
    if (!file) input.current?.click();
  };

  const save = async () => {
    if (!file || progress !== null) return;
    setError(null);
    setProgress(0);
    const target = projectId ?? (forProject || null);
    const result = await uploadPattern(file, { name, yarns, projectId: target, language, onProgress: setProgress });
    if (!result.ok) {
      setProgress(null);
      setError(result.error);
      return;
    }
    setOpen(false);
    setProgress(null);
    setFile(null);
    setName("");
    setYarns([]);
    setRound(round + 1);
    const next = afterSave ? afterSave(result.id, target) : target ? `/knitting/${target}` : `/patterns/${result.id}`;
    router.push(next);
    router.refresh();
  };

  const fileInput = (
    <input
      ref={input}
      type="file"
      accept="application/pdf,.pdf"
      className="sr-only"
      tabIndex={-1}
      aria-label={say(KNIT_PATTERN.choosePdf)}
      onChange={(event) => {
        choose(event.target.files?.[0]);
        event.target.value = "";
      }}
    />
  );

  return (
    <>
      {fileInput}
      {trigger === "fab" && <CreateFab label={say(KNIT_PATTERN.add)} onClick={openSheet} expanded={open} />}
      {trigger === "button" && (
        <Button type="button" variant="secondary" onClick={openSheet}>
          {say(KNIT_PATTERN.add)}
        </Button>
      )}
      <Modal open={open} onClose={() => progress === null && setOpen(false)} title={say(KNIT_PATTERN.add)}>
        <ModalBody className="space-y-5">
          <div>
            {file ? (
              <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3" data-pattern-file>
                <span className="grid h-11 w-9 shrink-0 place-items-center rounded-md bg-[var(--accent)] text-[10px] font-bold text-white">
                  PDF
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{file.name}</p>
                  <p className="text-xs text-slate-500">{formatBytes(file.size, language)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => input.current?.click()}
                  disabled={progress !== null}
                  className="press-text tap-inline shrink-0 text-sm font-medium text-[var(--accent-text)]"
                >
                  {say(KNIT_PATTERN.chooseAnother)}
                </button>
              </div>
            ) : (
              <>
                <Button type="button" variant="secondary" className="w-full" onClick={() => input.current?.click()}>
                  {say(KNIT_PATTERN.choosePdf)}
                </Button>
                <p className="mt-1.5 text-xs text-slate-500">{say(KNIT_PATTERN.pickHint)}</p>
              </>
            )}
          </div>

          <div>
            <Label htmlFor="pattern-name">{say(KNIT_PATTERN.name)}</Label>
            <Input id="pattern-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} />
          </div>

          <KnitPatternYarns key={round} idPrefix="new-pattern" onChange={setYarns} />

          {!projectId && projects.length > 0 && (
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-slate-700">{say(KNIT_PATTERN.forProject)}</legend>
              <div className="flex flex-wrap gap-2">
                <Chip name="pattern-project" value="" checked={forProject === ""} onChange={() => setForProject("")}>
                  {say(KNIT_PATTERN.noProject)}
                </Chip>
                {projects.map((project) => (
                  <Chip
                    key={project.id}
                    name="pattern-project"
                    value={project.id}
                    checked={forProject === project.id}
                    onChange={() => setForProject(project.id)}
                  >
                    {project.name}
                  </Chip>
                ))}
              </div>
            </fieldset>
          )}
        </ModalBody>
        <ModalFooter>
          {error && (
            <p className="mb-3 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}
          <Button
            type="button"
            className="relative w-full overflow-hidden"
            disabled={!file || !name.trim() || progress !== null}
            onClick={save}
          >
            {progress !== null && (
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 bg-white/25 transition-[width] duration-(--dur-base)"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            )}
            <span className="relative">
              {progress !== null
                ? say(KNIT_PATTERN.sending, { percent: Math.round(progress * 100) })
                : say(KNIT_PATTERN.save)}
            </span>
          </Button>
        </ModalFooter>
      </Modal>
    </>
  );
}
