---
name: o-implement
description: Carry out an approved plan up to its next hand-off — run every step that doesn't need the user, then re-check, batch and hand over the steps that do, in one go, each in paste-safe form with a readback. Use when an approved, active projects/<KEY>-N/plan.md has work left and the user says "carry on with <KEY>-N", "implement the plan", "do the next steps", "keep going", "what do you need from me", or answers a hand-off with "done". When resuming a plan in a new session. Not for a one-off edit or question with no plan behind it.
---

# Implementing an approved plan

Running a plan's steps is what agents already do. This skill is about the part that goes wrong:
**the steps only the user can do** — anything behind a UI, a 2FA prompt, `sudo`, a billing
screen, or credentials the agent doesn't hold. Those are where most of the back and forth is,
and where a plan's wrong assumptions about the environment surface, because the user is the one
who runs into them.

So the job is: get to the hand-off with everything else done, make each hand-off step right
*before* the user runs it, and hand them all over **once**.

It doesn't remove hand-offs, speed up agent work, or shorten anything that waits on the user's
calendar (a quiet window, a measurement period). Don't claim it does.

## 1. Gate

The plan must have `status: active` and an approval recorded in its execution log. If either is
missing, stop and say so — nothing is built before an approved plan exists (`/o-plan`).

## 2. Partition what's left

Read **the execution log as well as the steps**. Where a log entry corrects a step — a wrong
account name, a longer measurement window, a step that was replaced — **the log entry wins**.
A session that reads only the numbered steps will hand off the thing the plan already knows is
wrong.

Sort every remaining step into one of three groups:

- **agent** — the agent can do it now;
- **👤** — only the user can do it;
- **blocked** — waits on a 👤 step, an unanswered decision, or the calendar.

A 👤 step may move into an earlier batch than the plan put it **only if it is read-only or
reversible** — checking a setting, yes; turning on something billed or hard to undo, no. That
stays where the plan put it, or becomes a question.

**A step's label is a claim, not a fact — probe it before sorting.** A step the plan calls
agent work is only agent work if the agent can actually do it: write access to the paths it
touches, the credentials it needs, a privilege that doesn't prompt for a password. Check that
read-only now, the same way step 4 re-probes 👤 steps. An "agent" step that turns out to need
the user, discovered *after* the hand-off, costs a whole extra round trip; discovered here, it
just joins the batch. The same goes for the facts a recorded decision rested on: if one is
wrong, correct the step when the fix only narrows what was decided, and ask when it changes it.

Append the partition to the log, so the next session resumes from it rather than re-deriving it.

## 3. Run the agent steps

Every agent step that isn't blocked, before any hand-off. How to run them is already covered:
`/o-plan`'s "While executing", and whatever skills the workspace has for its own tests, releases
and deploys (its `CLAUDE.md` and the `lifecycle:` line in `.orbex-workspace` name them). This
step adds nothing to those.

## 4. Prepare each 👤 step

The part nothing else covers. For every 👤 step that's now unblocked:

- **Re-probe what it relies on**, now, from the agent's side: the account it runs as, that a
  path exists and a glob expands for *that* user, that the setting is visible where the
  instruction says to click, that a value exists before it's used. A plan's Current State was
  true when written, which may have been weeks ago.
- **Turn the plan's risks into probes.** For each risk in "Key Differences / Risks" that falls
  on this step, look for a read-only check that makes it concrete — the best one is often a
  probe the plan never asked for, one that turns "be careful at the prompt" into the exact
  prompts and the answer to each.
- **Write it in final, paste-safe form** — see the traps below.
- **Give it a readback**: what the user reports back, or what the agent checks afterwards, that
  proves it worked. If there's no direct readback (a secret's value), say so and name the
  indirect one (the next run's auth line).

**Probes are read-only.** Only on systems the plan already names, and nothing that changes
state — anything that does is a plan step, not a probe. A probe that needs elevated rights is
itself a 👤 step. The host's own safety rules apply on top of this.

**When a probe contradicts the plan**, the plan stays append-only: the **corrected** step goes
in the hand-off, and the log gets the reason under what the plan got wrong. **Don't edit the
numbered step.** Tidying it away loses exactly the record the plan exists to keep. If the
correction changes the plan's scope rather than a detail, stop and ask instead.

## 5. Hand off once

One block, every unblocked 👤 step in order. For each:

- **why** — one line;
- **the exact command or UI path**, as it is today;
- **what they should see** if it worked;
- **the readback** to send back.

Say what's blocked behind it and on what, so the user knows this isn't the last batch if it
isn't.

## 6. Log and stop

Append to the plan's log what ran, what's handed off, and anything a probe corrected. Then stop.

When the user reports back, **check the readbacks before going on** — a step that reports
success but fails its readback is a correction, logged like any other — then return to step 2.

## Stops for the user

- the approval gate (step 1);
- the batched hand-off (step 5);
- a decision the plan didn't settle;
- a probe that changes the plan's scope, not just a detail;
- anything the host's safety rules say to confirm — irreversible, outward-facing, financial.

## Doesn't

- start a 👤 step itself;
- merge, publish or deploy unless a plan step says to and a workspace skill covers how;
- chain into `/o-ship` — closing out is its own step, run when the work is live.

## Traps

Examples of the mechanism, not a complete list — a workspace will have its own:

- **A glob expanded by the wrong user.** `sudo cmd /restricted/dir/*` expands the `*` in the
  *calling* shell, as the unprivileged user, who may not be able to list the directory — so the
  command runs on nothing and reports a confident zero. Write it as
  `sudo sh -c 'cmd /restricted/dir/*'`.
- **A secret piped from empty stdin.** A CLI that reads a secret from stdin, run in a
  non-interactive shell, saves an empty value and reports success. Have the user enter it at
  the CLI's own prompt, and name the indirect readback.
- **A UI that can't show what the step names.** An instruction to clear or change something in
  an admin screen that never lists it — an orphaned record, a setting another layer
  overrides. Check the screen shows it before handing off, or hand off a different route.
- **A step its own log has since corrected.** See step 2: the log wins.
- **The account isn't the one the plan says.** Probe `whoami` (or the equivalent) rather than
  trusting a name written in Current State.
- **A status read at the wrong scope.** Something "inactive", "unused" or "disabled" at one
  level (a whole fleet, a network, an org) can still be in use at a level below it (one host,
  one site, one project). Before a step removes or changes it, check every scope it can be
  enabled at.
