"use client";

import * as React from "react";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  FileText,
  Info,
  Loader2,
  Mic,
  Square,
  Copy,
} from "lucide-react";
import {
  Lang,
  PRESET_EXCUSES,
  RebutAnswer,
  checkRebuttal,
  type Evidence,
  type Rebuttal,
} from "@/extract/rebut-check";
import savedRebuttals from "../../fixtures/rebuttals.demo.json";
import { useCase } from "@/components/case-provider";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/format";

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  readonly results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  readonly error: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

type WindowWithSpeech = Window & {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithSpeech;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const reducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const VERDICT_COPY: Record<Lang, Record<Rebuttal["verdict"], string>> = {
  en: {
    answerable: "Your documents answer this.",
    partly: "Your documents answer part of this.",
    not_answerable: "Your documents do not answer this yet.",
  },
  hi: {
    answerable: "आपके दस्तावेज़ इसका जवाब देते हैं।",
    partly: "आपके दस्तावेज़ इसका आंशिक जवाब देते हैं।",
    not_answerable: "आपके दस्तावेज़ अभी इसका पूरा जवाब नहीं देते।",
  },
};

function formatElapsed(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function getSpeechErrorText(code: string): string {
  switch (code) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission was denied. Allow access in your browser or type the excuse.";
    case "no-speech":
      return "No speech was detected. Try speaking again or type the excuse.";
    case "audio-capture":
      return "No microphone was found on this device. Type or paste the excuse instead.";
    case "network":
      return "Speech recognition could not reach the browser service. Type or paste the excuse instead.";
    default:
      return "Voice input stopped unexpectedly. Try again or type the excuse.";
  }
}

function VerdictBadge({ verdict, lang }: { verdict: Rebuttal["verdict"]; lang: Lang }) {
  const label = VERDICT_COPY[lang][verdict];
  if (verdict === "answerable") {
    return (
      <div className="inline-flex items-center gap-2 rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-3 py-1.5 text-[14px] font-semibold text-[var(--cleared)]">
        <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </div>
    );
  }
  if (verdict === "partly") {
    return (
      <div className="inline-flex items-center gap-2 rounded-[var(--radius-s)] bg-[var(--attention-tint)] px-3 py-1.5 text-[14px] font-semibold text-[var(--attention)]">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-2 rounded-[var(--radius-s)] bg-[var(--overdue-tint)] px-3 py-1.5 text-[14px] font-semibold text-[var(--overdue)]">
      <Info className="size-4 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

function EvidenceCard({
  ev,
  onOpen,
}: {
  ev: Evidence;
  onOpen: (el: HTMLElement) => void;
}) {
  const locationParts: string[] = [];
  if (ev.page !== null) locationParts.push(`Page ${ev.page}`);
  if (ev.line !== null) locationParts.push(`Line ${ev.line}`);
  const locationLabel = locationParts.join(", ");

  return (
    <button
      type="button"
      onClick={(e) => onOpen(e.currentTarget)}
      className="w-full text-left block rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--canvas)] p-3 space-y-2 hover:border-[var(--authority)] hover:bg-[var(--surface)] focus-visible:outline-none focus-visible:shadow-[var(--focus)] transition-colors cursor-pointer"
    >
      <blockquote className="border-l-2 border-[var(--hairline-strong)] pl-3 text-[13px] leading-5 text-[var(--ink)] break-words">
        {ev.excerpt}
      </blockquote>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] leading-4">
        <div className="flex flex-wrap items-center gap-1.5 text-[var(--ink-muted)] min-w-0">
          <FileText className="size-3.5 shrink-0 text-[var(--ink-faint)]" aria-hidden="true" />
          <span className="font-medium text-[var(--authority)] truncate max-w-[240px] sm:max-w-none">
            {ev.filename}
          </span>
          {locationLabel ? (
            <span className="text-[var(--ink-faint)] shrink-0">({locationLabel})</span>
          ) : null}
          <span className="font-data text-[var(--ink-faint)] shrink-0">
            · {formatDate(ev.date)}
          </span>
        </div>

        {ev.verified ? (
          <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--cleared-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--cleared)]">
            <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
            Matched in file
          </span>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-[var(--radius-s)] bg-[var(--attention-tint)] px-2 py-0.5 text-[12px] font-medium text-[var(--attention)]">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              Needs review
            </span>
            <span className="text-[12px] text-[var(--attention)]">
              Read from a scan, check against the file
            </span>
          </div>
        )}
      </div>
    </button>
  );
}

export function RebutTab() {
  const { caseResult, openDrawer } = useCase();
  const c = caseResult!;

  const [lang, setLang] = React.useState<Lang>("en");
  const [excuse, setExcuse] = React.useState("");
  const [speechSupported, setSpeechSupported] = React.useState(false);
  const [isListening, setIsListening] = React.useState(false);
  const [speechError, setSpeechError] = React.useState<string | null>(null);

  const [loadingMode, setLoadingMode] = React.useState<"idle" | "demo" | "live">("idle");
  const [elapsedSec, setElapsedSec] = React.useState(0);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<{ rebuttal: Rebuttal; lang: Lang } | null>(null);
  const [copiedWhatsapp, setCopiedWhatsapp] = React.useState(false);
  const [highlightedPoint, setHighlightedPoint] = React.useState<number | null>(null);

  const recognitionRef = React.useRef<BrowserSpeechRecognition | null>(null);
  const manualStopRef = React.useRef(false);
  const abortRef = React.useRef<AbortController | null>(null);
  const pointRefs = React.useRef<Record<number, HTMLLIElement | null>>({});
  const highlightTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    setSpeechSupported(Boolean(getSpeechRecognitionCtor()));
    return () => {
      recognitionRef.current?.abort();
      abortRef.current?.abort();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (loadingMode === "idle") return;
    setElapsedSec(0);
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [loadingMode]);

  const stopListening = React.useCallback(() => {
    manualStopRef.current = true;
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const handleLanguageChange = (nextLang: Lang) => {
    if (nextLang === lang) return;
    if (isListening) {
      manualStopRef.current = true;
      recognitionRef.current?.abort();
      setIsListening(false);
    }
    setSpeechError(null);
    const prevLang = lang;
    const matched = PRESET_EXCUSES.find((p) => p[prevLang].trim() === excuse.trim());
    if (matched) {
      setExcuse(matched[nextLang]);
    }
    setLang(nextLang);
  };

  const handleToggleMic = () => {
    if (isListening) {
      stopListening();
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    setSpeechError(null);
    manualStopRef.current = false;
    const prefix = excuse.trimEnd();
    const startedAt = Date.now();
    let gotTranscript = false;
    let sawError = false;

    try {
      const rec = new Ctor();
      rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
      rec.interimResults = true;
      rec.continuous = true;

      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          const t = event.results[i]?.[0]?.transcript?.trim();
          if (t) parts.push(t);
        }
        if (parts.length > 0) gotTranscript = true;
        const spoken = parts.join(" ");
        setExcuse(prefix ? `${prefix} ${spoken}` : spoken);
      };

      rec.onerror = (event) => {
        sawError = true;
        setIsListening(false);
        setSpeechError(getSpeechErrorText(event.error));
      };

      rec.onend = () => {
        setIsListening(false);
        if (!gotTranscript && !sawError && !manualStopRef.current && Date.now() - startedAt < 1000) {
          setSpeechError("No audio input was detected. Check microphone permission or type the excuse.");
        }
      };

      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setSpeechError("Voice input could not start on this browser. Type the excuse instead.");
    }
  };

  const handleCancelRequest = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoadingMode("idle");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = excuse.trim();
    if (!trimmed || loadingMode !== "idle") return;

    if (isListening) {
      stopListening();
    }

    setErrorMsg(null);
    setSpeechError(null);
    setResult(null);
    abortRef.current?.abort();

    const controller = new AbortController();
    abortRef.current = controller;

    const matchedPreset = c.synthetic
      ? PRESET_EXCUSES.find((p) => p[lang].trim() === trimmed)
      : undefined;

    if (c.synthetic && matchedPreset) {
      setLoadingMode("demo");
      try {
        if (!reducedMotion()) {
          await new Promise<void>((resolve, reject) => {
            const onAbort = () => {
              window.clearTimeout(timer);
              reject(new DOMException("Aborted", "AbortError"));
            };
            const timer = window.setTimeout(() => {
              controller.signal.removeEventListener("abort", onAbort);
              resolve();
            }, 1200);
            controller.signal.addEventListener("abort", onAbort, { once: true });
          });
        }
        const record = savedRebuttals as Record<string, Record<Lang, unknown>>;
        const raw = record[matchedPreset.id]?.[lang];
        const parsed = RebutAnswer.parse(raw);
        const checked = checkRebuttal(c, parsed);
        if (!controller.signal.aborted) {
          setResult({ rebuttal: checked, lang });
          setCopiedWhatsapp(false);
          setHighlightedPoint(null);
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          setErrorMsg(err instanceof Error ? err.message : "Could not check the saved rebuttal.");
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setLoadingMode("idle");
      }
      return;
    }

    setLoadingMode("live");
    try {
      const res = await fetch("/api/rebut", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ excuse: trimmed, lang, case: c }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = (await res.text()).trim();
        setErrorMsg(text || `Could not get an answer (${res.status}).`);
        return;
      }
      const data: unknown = await res.json();
      const parsed = RebutAnswer.parse(data);
      const checked = checkRebuttal(c, parsed);
      setResult({ rebuttal: checked, lang });
      setCopiedWhatsapp(false);
      setHighlightedPoint(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : "Could not reach /api/rebut.");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setLoadingMode("idle");
    }
  };

  const handleJumpToPoint = (pointNumber: number) => {
    const el = pointRefs.current[pointNumber];
    if (!el) return;
    el.scrollIntoView({
      behavior: reducedMotion() ? "auto" : "smooth",
      block: "center",
    });
    setHighlightedPoint(pointNumber);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedPoint(null);
    }, 1800);
  };

  const handleCopyWhatsapp = async () => {
    if (!result) return;
    const proofLines = result.rebuttal.points
      .map((point, index) => {
        const first = point.evidence[0];
        if (!first) return null;
        return `[${index + 1}] ${first.filename}, ${formatDate(first.date)}: "${first.excerpt}"`;
      })
      .filter((line): line is string => line !== null);

    const text = [result.rebuttal.reply, "", "Proof:", ...proofLines].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWhatsapp(true);
      window.setTimeout(() => setCopiedWhatsapp(false), 2000);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const renderReplyWithCitations = (rebuttal: Rebuttal) => {
    const segments = rebuttal.reply.split(/(\[\d+\])/g);
    return segments.map((part, idx) => {
      const m = /^\[(\d+)\]$/.exec(part);
      if (!m) {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }
      const num = Number(m[1]);
      if (num < 1 || num > rebuttal.points.length) {
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      }
      return (
        <button
          key={idx}
          type="button"
          onClick={() => handleJumpToPoint(num)}
          aria-label={`Jump to point ${num}`}
          className="inline-flex items-center justify-center relative -top-1 mx-0.5 min-h-[20px] min-w-[24px] rounded-[var(--radius-s)] border border-[var(--hairline-strong)] bg-[var(--authority-tint)] px-1.5 py-0.5 font-data text-[12px] leading-none font-semibold text-[var(--authority)] hover:bg-[var(--authority)] hover:text-white focus-visible:outline-none focus-visible:shadow-[var(--focus)] cursor-pointer align-baseline"
        >
          [{num}]
        </button>
      );
    });
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <section className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <p className="text-[15px] leading-6 font-medium text-[var(--ink)] max-w-2xl">
            Your buyer has a reason not to pay? DueProof answers it with your own documents.
          </p>

          <div
            role="group"
            aria-label="Answer language"
            className="inline-flex rounded-[var(--radius-s)] border border-[var(--hairline-strong)] bg-[var(--canvas)] p-0.5 shrink-0"
          >
            {(["en", "hi"] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => handleLanguageChange(code)}
                aria-pressed={lang === code}
                className={`min-h-[28px] rounded-[calc(var(--radius-s)-1px)] px-3 text-[13px] font-medium cursor-pointer ${
                  lang === code
                    ? "bg-[var(--surface)] text-[var(--ink)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink)]"
                }`}
              >
                {code === "en" ? "English" : "हिन्दी"}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Common buyer excuses">
          {PRESET_EXCUSES.map((preset) => {
            const chipText = preset[lang];
            const selected = excuse.trim() === chipText.trim();
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setExcuse(chipText);
                  setErrorMsg(null);
                }}
                aria-pressed={selected}
                className={`min-h-[36px] rounded-[var(--radius-m)] border px-3 py-2 text-left text-[13px] leading-5 cursor-pointer transition-colors ${
                  selected
                    ? "border-[var(--authority)] bg-[var(--authority-tint)] text-[var(--authority)] font-medium"
                    : "border-[var(--hairline-strong)] bg-[var(--canvas)] text-[var(--ink)] hover:bg-[var(--row-hover)]"
                }`}
              >
                {chipText}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="excuse-input"
              className="text-[14px] leading-5 font-medium text-[var(--ink)]"
            >
              Paste or say what the buyer told you
            </label>

            {speechSupported ? (
              <div className="flex items-center gap-2">
                {isListening ? (
                  <>
                    <span
                      role="status"
                      aria-live="polite"
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-s)] bg-[var(--overdue-tint)] px-2.5 py-1 text-[12px] font-medium text-[var(--overdue)]"
                    >
                      <Mic className="size-3.5 shrink-0" aria-hidden="true" />
                      Listening
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={stopListening}
                      className="h-8 rounded-[var(--radius-s)] border-[var(--hairline-strong)] bg-[var(--surface)] text-[var(--ink)] text-[13px] px-2.5 cursor-pointer"
                    >
                      <Square className="size-3.5 shrink-0" aria-hidden="true" />
                      Stop
                    </Button>
                  </>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleToggleMic}
                    aria-label={
                      lang === "hi"
                        ? "Speak excuse in Hindi"
                        : "Speak excuse in English"
                    }
                    className="h-8 rounded-[var(--radius-s)] border-[var(--hairline-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--row-hover)] text-[13px] px-2.5 cursor-pointer"
                  >
                    <Mic className="size-3.5 shrink-0 text-[var(--authority)]" aria-hidden="true" />
                    Speak excuse
                  </Button>
                )}
              </div>
            ) : null}
          </div>

          <textarea
            id="excuse-input"
            rows={2}
            value={excuse}
            onChange={(e) => {
              setExcuse(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder={
              lang === "hi"
                ? "जैसे: हमारे परचेज़ ऑर्डर में ज्यादा दिनों का क्रेडिट है..."
                : "Example: Your goods were short delivered, so accounts has kept the bill on hold."
            }
            className="w-full rounded-[var(--radius-m)] border border-[var(--hairline-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-[14px] leading-6 text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none focus-visible:shadow-[var(--focus)] resize-y"
          />

          {speechError ? (
            <p role="alert" className="text-[13px] leading-5 text-[var(--attention)]">
              {speechError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              type="submit"
              disabled={!excuse.trim() || loadingMode !== "idle"}
              className="h-10 rounded-[var(--radius-s)] bg-[var(--authority)] hover:bg-[#172E6E] text-white px-5 text-[14px] font-medium cursor-pointer disabled:opacity-50"
            >
              Answer it
            </Button>

            {loadingMode !== "idle" ? (
              <div className="flex flex-wrap items-center gap-3">
                <div
                  role="status"
                  aria-live="polite"
                  className="inline-flex items-center gap-2 text-[13px] text-[var(--ink-muted)]"
                >
                  <Loader2 className="size-4 animate-spin text-[var(--authority)] shrink-0" aria-hidden="true" />
                  <span>
                    {loadingMode === "demo"
                      ? "Reading your documents"
                      : `Claude is checking ${c.events.length} pieces of evidence`}
                  </span>
                  <span className="font-data text-[var(--ink-faint)]">
                    {formatElapsed(elapsedSec)}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCancelRequest}
                  className="h-8 rounded-[var(--radius-s)] border-[var(--hairline-strong)] bg-[var(--surface)] text-[var(--ink)] text-[13px] px-3 cursor-pointer"
                >
                  Cancel
                </Button>
              </div>
            ) : null}
          </div>
        </form>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-[var(--radius-m)] border border-[var(--overdue)] bg-[var(--overdue-tint)] p-3.5 flex items-start gap-2.5 text-[13px] leading-5 text-[var(--overdue)]"
          >
            <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span className="break-words">{errorMsg}</span>
          </div>
        ) : null}
      </section>

      {result ? (
        <section aria-live="polite" className="space-y-6">
          <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--surface)] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <VerdictBadge verdict={result.rebuttal.verdict} lang={result.lang} />

              <button
                type="button"
                onClick={handleCopyWhatsapp}
                className="min-h-[32px] inline-flex items-center gap-1.5 rounded-[var(--radius-s)] border border-[var(--hairline-strong)] bg-[var(--surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--ink)] hover:bg-[var(--row-hover)] focus-visible:outline-none focus-visible:shadow-[var(--focus)] cursor-pointer whitespace-nowrap"
              >
                {copiedWhatsapp ? (
                  <>
                    <Check className="size-3.5 text-[var(--cleared)]" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5 text-[var(--ink-muted)]" aria-hidden="true" />
                    Copy WhatsApp message
                  </>
                )}
              </button>
            </div>

            <div className="rounded-[var(--radius-m)] border border-[var(--hairline)] bg-[var(--canvas)] p-4 text-[15px] leading-7 text-[var(--ink)]">
              {renderReplyWithCitations(result.rebuttal)}
            </div>
          </div>

          <section aria-labelledby="rebut-points-heading" className="space-y-3">
            <h2
              id="rebut-points-heading"
              className="text-[16px] leading-6 font-semibold text-[var(--ink)]"
            >
              Supporting points from your records
            </h2>

            <ol className="space-y-4">
              {result.rebuttal.points.map((point, idx) => {
                const pointNum = idx + 1;
                const highlighted = highlightedPoint === pointNum;
                return (
                  <li
                    key={pointNum}
                    id={`rebut-point-${pointNum}`}
                    ref={(el) => {
                      pointRefs.current[pointNum] = el;
                    }}
                    className={`rounded-[var(--radius-m)] border p-5 space-y-3 transition-colors ${
                      highlighted
                        ? "border-[var(--authority)] bg-[var(--authority-tint)]"
                        : "border-[var(--hairline)] bg-[var(--surface)]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="font-data inline-flex size-6 shrink-0 items-center justify-center rounded-[var(--radius-s)] border border-[var(--hairline-strong)] bg-[var(--canvas)] text-[12px] font-semibold text-[var(--ink)] mt-0.5">
                        {pointNum}
                      </span>
                      <p className="text-[15px] leading-6 font-medium text-[var(--ink)]">
                        {point.text}
                      </p>
                    </div>

                    <div className="space-y-2 pl-9">
                      {point.evidence.map((ev, evIdx) => (
                        <EvidenceCard
                          key={`${ev.eventId}-${evIdx}`}
                          ev={ev}
                          onOpen={(triggerEl) =>
                            openDrawer({ kind: "document", docId: ev.docId }, triggerEl)
                          }
                        />
                      ))}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          <p className="text-[12px] leading-4 text-[var(--ink-faint)]">
            Drafted from your documents. Read it before you send it.
          </p>
        </section>
      ) : null}
    </div>
  );
}
