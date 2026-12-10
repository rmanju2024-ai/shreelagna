// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatAvatar } from "./chat-avatar";

vi.mock("next/image", () => ({
  default: (props: { src: string; alt: string; fill?: boolean }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={props.src} alt={props.alt} data-fill={props.fill ? "1" : "0"} />
  ),
}));

afterEach(cleanup);

describe("ChatAvatar", () => {
  it("shows the first letter when there is no photo", () => {
    const { container } = render(<ChatAvatar name="Priya" />);
    expect(container.querySelector(".wa-avatar")?.textContent).toBe("P");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("renders a filled photo for the thread list and thread head", () => {
    const { container, rerender } = render(<ChatAvatar name="Anu" src="/media/anu.jpg" />);
    const photo = container.querySelector("img");
    expect(photo?.getAttribute("src")).toBe("/media/anu.jpg");
    expect(photo?.getAttribute("data-fill")).toBe("1");
    expect(photo?.getAttribute("alt")).toBe("");

    rerender(<ChatAvatar name="Anu" src="/media/anu.jpg" size="sm" />);
    expect(container.querySelector(".wa-avatar.is-sm")).toBeTruthy();
  });
});

