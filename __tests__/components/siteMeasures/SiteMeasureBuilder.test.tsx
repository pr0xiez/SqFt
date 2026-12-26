// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SiteMeasureBuilderView } from "@/components/siteMeasures/SiteMeasureBuilder";
import { ToastProvider } from "@/components/ui/Toast";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => vi.unstubAllGlobals());

it("opens a returning editor with the prior save's rooms and revision, without interrupting live edits", async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: 60_000 } },
  });
  const empty = { id: 1, items: [], roomRevision: 0, date: "2026-06-07" };
  client.setQueryData(["siteMeasures", 1], empty);
  const kitchen = { id: 42, type: "room", name: "Kitchen", l: 12, w: 9 };
  let finish!: (response: Response) => void;
  const firstSave = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockReturnValueOnce(firstSave)
    .mockResolvedValueOnce(
      Response.json({
        ...empty,
        items: [kitchen, { id: 43, type: "room", name: "Hall" }],
        roomRevision: 2,
      })
    );
  vi.stubGlobal("fetch", fetch);
  function open() {
    return render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <SiteMeasureBuilderView siteMeasureId={1} />
        </ToastProvider>
      </QueryClientProvider>
    );
  }
  const first = open();
  fireEvent.click(screen.getByText("+ Add Room"));
  fireEvent.change(screen.getByPlaceholderText("Room name"), {
    target: { value: "Kitchen" },
  });
  fireEvent.change(screen.getByPlaceholderText("L"), {
    target: { value: "12" },
  });
  fireEvent.change(screen.getByPlaceholderText("W"), {
    target: { value: "9" },
  });
  first.unmount(); // flush before the debounce
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
  open();
  expect(screen.queryByText("+ Add Room")).toBeNull();
  finish(Response.json({ ...empty, items: [kitchen], roomRevision: 1 }));
  await screen.findByDisplayValue("Kitchen");
  fireEvent.click(screen.getByText("+ Add Room"));
  const hall = screen.getByDisplayValue("New Room");
  fireEvent.change(hall, { target: { value: "Hall" } });
  fireEvent.blur(hall);
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toMatchObject({
    roomSave: { baseRevision: 1, revision: 2 },
    items: [{ id: 42, name: "Kitchen" }, { name: "Hall" }],
  });
  await waitFor(() => expect(client.isMutating()).toBe(0));
  expect(screen.getByDisplayValue("Hall")).toBe(hall);
});
