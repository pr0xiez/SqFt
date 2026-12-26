import { type RoomItem, roomSegments, roomSqft } from "@/lib/utils";

interface Props {
  rooms: RoomItem[];
}

export function RoomsList({ rooms }: Props) {
  if (rooms.length === 0) return null;
  return (
    <section className="mb-8">
      <h2 className="type-heading">Rooms included</h2>
      <ul className="card mt-3 px-4 sm:px-6 py-1 divide-y divide-[var(--line)] print:shadow-none">
        {rooms.map((r) => {
          const sqft = Math.round(roomSqft(r));
          const boxes = roomSegments(r);
          const first = boxes[0];
          const dim =
            boxes.length > 1
              ? `${boxes.length} areas`
              : first?.w && first?.l
                ? `${first.w}×${first.l}`
                : "";
          return (
            <li
              key={r.id}
              className="flex items-center justify-between gap-3 min-h-[52px] py-2"
            >
              <span className="min-w-0 text-[16px] leading-6 font-medium text-[var(--ink)]">
                {r.name || "Room"}
              </span>
              <span className="type-figure text-[14px] leading-5 text-[var(--muted)] whitespace-nowrap">
                {dim ? `${dim} · ` : ""}
                {sqft} sqft
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
