import { formatShortDate } from "@/lib/format";

export function DateTile({ date }: { date: string }) {
  const [day, month] = formatShortDate(date).split(" ");
  return (
    <time
      dateTime={date}
      className="inline-flex w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-fb-blue-soft py-2 leading-none text-fb-blue"
    >
      <span className="text-[11px] font-bold uppercase tracking-wider">{month}</span>
      <span className="mt-1 text-xl font-bold leading-none">{day}</span>
    </time>
  );
}
