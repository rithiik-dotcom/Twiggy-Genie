"use client";

import { useState, type ReactNode } from "react";
import {
  addTwiggy,
  claudeCodeCommand,
  type AssistantApp,
} from "@/domain/mcp-config";
import { call } from "./api";
import { CopyButton } from "./copy-button";
import { Dialog } from "./dialog";

const APPS = [
  { id: "claude", label: "Claude Desktop" },
  { id: "cursor", label: "Cursor" },
  { id: "claude-code", label: "Claude Code" },
  { id: "other", label: "Another app" },
] as const;
type AppId = (typeof APPS)[number]["id"];

const PLACEHOLDER = "YOUR_TOKEN";

const date = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  timeZone: "Asia/Kolkata",
});

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="mt-7 list-decimal pl-1 marker:font-bold">
      <h3 className="font-bold">{title}</h3>
      <div className="mt-1 space-y-3">{children}</div>
    </li>
  );
}

const Code = ({ children }: { children: ReactNode }) => (
  <code className="rounded-md bg-surface px-1.5 py-0.5 font-mono text-[15px] wrap-anywhere">{children}</code>
);

function Snippet({ text, label, ready }: { text: string; label: string; ready: boolean }) {
  return (
    <div>
      <pre tabIndex={0} aria-label={label} className="max-h-80 overflow-auto rounded-xl bg-ink p-4 font-mono text-[14px] leading-normal text-white">
        {text}
      </pre>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <CopyButton text={text} disabled={!ready} />
        {!ready && <span className="text-base text-muted">Add your token in step 1 first</span>}
      </div>
    </div>
  );
}

/** Builds the finished file, whatever else is already in it. */
function SettingsFile({ app, url, token, ready }: { app: AssistantApp; url: string; token: string; ready: boolean }) {
  const [existing, setExisting] = useState("");
  const { file, problem } = addTwiggy(existing, app, url, token);
  return (
    <>
      <label className="block font-semibold">
        What is in the file now?
        <span className="block text-base font-normal text-muted">
          Leave this empty if the file is new. Otherwise paste all of it, and
          your other settings are kept. It stays in this browser.
        </span>
        <textarea
          className="field font-mono text-[15px]"
          rows={4}
          spellCheck={false}
          autoComplete="off"
          value={existing}
          onChange={(event) => setExisting(event.target.value)}
          placeholder="{ }"
        />
      </label>
      {problem ? (
        <p role="alert" className="text-chilli">{problem}.</p>
      ) : (
        <>
          <p>Replace everything in the file with this, and save.</p>
          <Snippet text={file ?? ""} label="New settings file" ready={ready} />
        </>
      )}
    </>
  );
}

export function ConnectAssistant({
  url,
  tokenExpiry,
}: {
  url: string;
  /** Set when there is a working token already. It cannot be shown again. */
  tokenExpiry: string | null;
}) {
  const [app, setApp] = useState<AppId>("claude");
  const [token, setToken] = useState("");
  const [expiry, setExpiry] = useState(tokenExpiry);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const ready = token.trim() !== "";
  const shown = token.trim() || PLACEHOLDER;

  async function create() {
    setAsking(false);
    setBusy(true);
    const { data, error } = await call<{ token: string; expires_at: string }>("POST", "/api/mcp-token");
    setBusy(false);
    setProblem(error?.message ?? null);
    if (!data) return;
    setToken(data.token);
    setExpiry(data.expires_at);
  }

  return (
    <>
      <div className="mt-7 flex flex-wrap gap-2" role="group" aria-label="Your app">
        {APPS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={app === id}
            onClick={() => setApp(id)}
            className="min-h-11 rounded-xl border border-[#cfc4be] px-4 pt-0.5 font-semibold hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
          >
            {label}
          </button>
        ))}
      </div>

      <ol className="pl-6">
        <Step title="Get your token">
          <p>
            It works like a password for ordering as you, so keep it private.
            {expiry && !ready && ` You already have one that works until ${date.format(new Date(expiry))}. We cannot show it again.`}
          </p>
          <label className="block font-semibold">
            {expiry ? "Your token" : "Your token appears here"}
            <span className="mt-1.5 flex flex-wrap gap-2">
              <input
                id="token"
                className="field mt-0 min-w-0 flex-1 basis-60 font-mono text-[15px]"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                placeholder={expiry ? "Paste the one you saved" : "twg_…"}
                autoComplete="off"
                spellCheck={false}
              />
              {ready && <CopyButton text={token.trim()} label="Copy token" />}
            </span>
          </label>
          {!ready && (
            <button type="button" className="button" disabled={busy} onClick={() => (expiry ? setAsking(true) : void create())}>
              {expiry ? "Replace my token" : "Create my token"}
            </button>
          )}
          {ready && <p className="text-base text-muted">It is filled in below. Once you leave this page we cannot show it again.</p>}
          {problem && <p role="alert" className="text-chilli">{problem}.</p>}
        </Step>

        {app === "claude" && (
          <>
            <Step title="Open Claude's settings file">
              <p>
                In Claude Desktop, open <b>Settings</b>, then <b>Developer</b>,
                then <b>Edit Config</b>. That shows you the file{" "}
                <Code>claude_desktop_config.json</Code>. Open it in Notepad or
                TextEdit.
              </p>
              <p className="text-base text-muted">
                Claude needs <a className="underline" href="https://nodejs.org" target="_blank" rel="noreferrer">Node.js</a>{" "}
                on your computer to connect. Install the LTS version if you do
                not have it.
              </p>
            </Step>
            <Step title="Add Twiggy">
              <SettingsFile key="claude" app="claude" url={url} token={shown} ready={ready} />
            </Step>
            <Step title="Restart Claude">
              <p>Quit Claude completely, not just the window, and open it again.</p>
            </Step>
          </>
        )}
        {app === "cursor" && (
          <>
            <Step title="Open Cursor's settings file">
              <p>
                On Mac or Linux it is <Code>~/.cursor/mcp.json</Code>. On Windows
                it is <Code>%USERPROFILE%\.cursor\mcp.json</Code>. Create it if it
                is not there.
              </p>
            </Step>
            <Step title="Add Twiggy">
              <SettingsFile key="cursor" app="cursor" url={url} token={shown} ready={ready} />
            </Step>
            <Step title="Restart Cursor">
              <p>Close Cursor and open it again.</p>
            </Step>
          </>
        )}
        {app === "claude-code" && (
          <>
            <Step title="Run this in your terminal">
              <Snippet text={claudeCodeCommand(url, shown)} label="Command" ready={ready} />
            </Step>
            <Step title="Check the connection">
              <p>
                Start Claude Code, type <Code>/mcp</Code>, and look for twiggy in
                the list.
              </p>
            </Step>
          </>
        )}
        {app === "other" && (
          <Step title="Add a remote MCP server">
            <p>Choose Streamable HTTP as the type, and use this address and header.</p>
            <Snippet text={url} label="Server address" ready />
            <Snippet text={`Authorization: Bearer ${shown}`} label="Header" ready={ready} />
          </Step>
        )}
        <Step title="Ask for food">
          <p>
            Try “Find me a spicy veg dish under ₹300 on Twiggy, and show me the
            total before ordering”. The order also shows up here, under Orders.
          </p>
        </Step>
      </ol>

      {asking && (
        <Dialog title="Replace your token?" onClose={() => setAsking(false)}>
          <p className="text-muted">
            The old one stops working right away. Every assistant that uses it
            is disconnected until you give it the new one.
          </p>
          <div className="mt-6 grid gap-2 sm:grid-cols-2">
            <button type="button" className="button-secondary" onClick={() => setAsking(false)}>
              Keep the old one
            </button>
            <button type="button" className="button" onClick={() => void create()}>
              Replace it
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
