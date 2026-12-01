import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SetCardsModal } from "@/components/planner/set-cards-modal";
import { SmallScreenNotice } from "@/components/planner/small-screen-notice";
import { makeCard } from "@/__tests__/fixtures";

describe("SetCardsModal clarity updates", () => {
  afterEach(() => {
    cleanup();
  });

  function renderModal(overrides?: Partial<React.ComponentProps<typeof SetCardsModal>>) {
    const cardA = makeCard("op01-001", { name: "Monkey.D.Luffy", marketPrice: 12.5 });
    const cardB = makeCard("op01-002", { name: "Roronoa Zoro", marketPrice: 8.25 });

    const props: React.ComponentProps<typeof SetCardsModal> = {
      sets: [
        {
          id: "OP-01",
          code: "OP-01",
          name: "Romance Dawn",
          cardCount: 121,
          category: "booster",
        },
      ],
      selectedSetId: "OP-01",
      modalOpen: true,
      closeSetModal: vi.fn(),
      selectedSet: {
        id: "OP-01",
        code: "OP-01",
        name: "Romance Dawn",
        cardCount: 121,
        category: "booster",
      },
      cardLoading: false,
      filteredCards: [cardA, cardB],
      modalSearch: "Luffy",
      setModalSearch: vi.fn(),
      remainingPageCapacity: 7,
      activePagePlacedCardIds: ["op01-002"],
      placeCardsInNextEmptySlots: vi.fn(),
      catalogMode: "bulk",
      singleSlotId: null,
      selectModalSet: vi.fn().mockResolvedValue(undefined),
      submitModalSearch: vi.fn().mockResolvedValue(undefined),
      placeCardInSlot: vi.fn(),
      ...overrides,
    };

    render(<SetCardsModal {...props} />);
    return props;
  }

  it("renders a visible Search button that submits the search query", () => {
    const props = renderModal({ modalSearch: "Shanks" });

    const searchButton = screen.getByRole("button", { name: "Search" });
    fireEvent.click(searchButton);

    expect(props.submitModalSearch).toHaveBeenCalledWith("Shanks");
  });

  it("renders skeleton card tiles while loading", () => {
    renderModal({ cardLoading: true });

    expect(screen.getByLabelText("Loading cards")).toBeTruthy();
    expect(screen.queryByText("Loading cards...")).toBeNull();
  });

  it("shows selected checkmarks, On page label, and sticky selection counter", () => {
    const props = renderModal();

    expect(screen.getByText("0 of 7 selected")).toBeTruthy();
    expect(screen.getByText("On page")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Monkey\.D\.Luffy/ }));

    expect(screen.getByLabelText("Selected")).toBeTruthy();
    expect(screen.getByText("1 of 7 selected")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Add 1 card" }));
    expect(props.placeCardsInNextEmptySlots).toHaveBeenCalledWith(["op01-001"]);
    expect(props.closeSetModal).toHaveBeenCalledTimes(1);
  });
});

describe("SmallScreenNotice", () => {
  afterEach(() => {
    cleanup();
  });

  it("asks users to switch to a larger screen without a bypass", () => {
    render(<SmallScreenNotice />);

    expect(screen.getByRole("heading", { name: "Switch to a larger screen" })).toBeTruthy();
    expect(screen.getByText(/at least 1024 pixels wide/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
