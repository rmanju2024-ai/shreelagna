// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AlertsList, type AlertRow } from "./alerts-list";

const acknowledge = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
vi.mock("@/app/app/alerts/seen-actions", () => ({ acknowledgeAlerts: acknowledge }));
vi.mock("@/components/live-refresh", () => ({ LiveRefresh: () => null }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

const row = (n: number, patch: Partial<AlertRow> = {}): AlertRow => ({
  id: `alert-${n}`,
  unread: false,
  name: `Member ${n}`,
  detail: "viewed your profile",
  when: "Today",
  createdAt: "2026-12-05T12:00:00+00:00",
  photo: null,
  href: `/browse/member-${n}?from=alerts`,
  kind: "profile_view",
  ...patch,
});

beforeEach(() => {
  window.history.replaceState(null, "", "/app/alerts");
  acknowledge.mockReset().mockResolvedValue(true);
  refresh.mockReset();
});
afterEach(cleanup);

describe("member Alerts", () => {
  it("only acknowledges unread versions after mount and keeps their visit highlight", async () => {
    const alerts = [row(1, { unread: true }), row(2)];
    expect(renderToString(<AlertsList profileId="mine" alerts={alerts} />)).toContain("Unread");
    expect(acknowledge).not.toHaveBeenCalled();

    const { rerender } = render(<AlertsList profileId="mine" alerts={alerts} />);
    expect(screen.getByRole("img", { name: "Unread" })).toBeTruthy();
    expect(acknowledge).toHaveBeenCalledExactlyOnceWith({
      profileId: "mine", firstView: true, rows: [{ id: "alert-1", createdAt: alerts[0].createdAt }],
    });
    await waitFor(() => expect(refresh).toHaveBeenCalled());

    rerender(<AlertsList profileId="mine" alerts={[row(1), row(2)]} />);
    expect(screen.queryByRole("img", { name: "Unread" })).toBeNull();
    expect(screen.getByRole("img", { name: "New on this visit" })).toBeTruthy();
    expect(acknowledge).toHaveBeenCalledTimes(1);

    const later = row(1, { unread: true, createdAt: "2026-12-05T12:01:00+00:00" });
    rerender(<AlertsList profileId="mine" alerts={[later, row(2)]} />);
    await waitFor(() => expect(acknowledge).toHaveBeenLastCalledWith({
      profileId: "mine", firstView: false, rows: [{ id: later.id, createdAt: later.createdAt }],
    }));
  });

  it("leaves a failed acknowledgement retryable without hiding unread alerts", async () => {
    acknowledge.mockResolvedValueOnce(false);
    render(<AlertsList profileId="mine" alerts={[row(1, { unread: true })]} />);
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
    expect(acknowledge).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("img", { name: "Unread" })).toBeTruthy();
  });

  it("keeps the active page in the URL, moves focus to the list and clamps stale pages", () => {
    const alerts = Array.from({ length: 22 }, (_, i) => row(i + 1));
    window.history.replaceState(null, "", "/app/alerts?tag=inbox");
    const { rerender } = render(<AlertsList profileId="mine" alerts={alerts} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(20);

    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(window.location.search).toBe("?tag=inbox&page=2");
    expect(document.activeElement).toBe(screen.getByRole("list", { name: "Recent alerts" }));
    rerender(<AlertsList profileId="mine" alerts={alerts} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /Member 21/ }));
    expect(screen.getByRole("link", { name: "Go to profile" }).getAttribute("href")).toBe("/browse/member-21?from=alerts");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(window.location.search).toBe("?tag=inbox");
    window.history.replaceState(null, "", "/app/alerts?page=8");
    rerender(<AlertsList profileId="mine" alerts={alerts.slice(0, 3)} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("navigation", { name: "Alert pages" })).toBeNull();
  });

  it("does not invite opening an alert with no destination", () => {
    render(<AlertsList profileId="mine" alerts={[row(1, { href: null })]} />);
    expect(screen.queryByRole("button", { name: /Member 1/ })).toBeNull();
    expect(screen.queryByText("Open →")).toBeNull();
    expect(screen.getByText("Member 1")).toBeTruthy();
  });

  it("opens Expert's note in a premium popup with profile name and ID", async () => {
    render(
      <AlertsList
        profileId="mine"
        alerts={[
          row(1, {
            name: "Expert's note",
            detail: "Your profile looks very good.",
            href: null,
            kind: "staff_review",
            expertPopup: {
              note: "Your profile looks very good.",
              profileName: "Jayesh",
              memberCode: "SL010003",
              profileHref: "/app/profiles/mine",
            },
          }),
        ]}
      />,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Expert's note/i }));
    const dialog = await screen.findByRole("dialog", { name: /Expert's note/i });
    expect(dialog.textContent).toMatch(/Jayesh · SL010003/);
    expect(dialog.textContent).toMatch(/Your profile looks very good/);
    expect(screen.getByRole("link", { name: "Go to profile" }).getAttribute("href")).toBe("/app/profiles/mine");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("acknowledges long histories without dropping older unread alerts", async () => {
    const alerts = Array.from({ length: 1001 }, (_, index) => row(index + 1, { unread: true }));
    render(<AlertsList profileId="mine" alerts={alerts} />);
    await waitFor(() => expect(acknowledge).toHaveBeenCalledTimes(2));
    expect(acknowledge.mock.calls[0][0].rows).toHaveLength(1000);
    expect(acknowledge.mock.calls[1][0]).toMatchObject({
      firstView: false, rows: [{ id: "alert-1001" }],
    });
  });
});
