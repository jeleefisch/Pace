import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  Clock3,
  Plus,
  Sparkles,
} from "lucide-react";
import Badge from "@/components/ui/Badge";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import ProgressBar from "@/components/ui/ProgressBar";

const summaryCards = [
  {
    label: "Monthly Earnings",
    value: "₱24,850",
    detail: "For December 2026",
    icon: ArrowUpRight,
    tone: "purple",
  },
  {
    label: "Pending Salary",
    value: "₱8,400",
    detail: "From 6 work shifts",
    icon: Clock3,
    tone: "blue",
  },
  {
    label: "Received Salary",
    value: "₱16,450",
    detail: "Updated this month",
    icon: ArrowDownLeft,
    tone: "green",
  },
  {
    label: "Total Shifts",
    value: "18",
    detail: "4 shifts this week",
    icon: CalendarDays,
    tone: "orange",
  },
];

const recentShifts = [
  { date: "Dec 18, 2026", day: "Friday", hours: "8 hours", amount: "₱1,200" },
  { date: "Dec 16, 2026", day: "Wednesday", hours: "7.5 hours", amount: "₱1,125" },
  { date: "Dec 14, 2026", day: "Monday", hours: "8 hours", amount: "₱1,200" },
];

const toneStyles = {
  purple: "bg-[#F0EDFA] text-[#7566B3]",
  blue: "bg-[#E8F0FA] text-[#7895C9]",
  green: "bg-[#EAF5F0] text-[#4A9275]",
  orange: "bg-[#FFF3E8] text-[#C9864A]",
};

function SummaryCard({ label, value, detail, icon: Icon, tone }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[#77758A]">{label}</p>
          <p className="mt-3 text-[26px] font-semibold tracking-tight text-[#24213F]">
            {value}
          </p>
        </div>
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${toneStyles[tone]}`}>
          <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
        </span>
      </div>
      <p className="mt-2 text-xs text-[#8D8B9E]">{detail}</p>
    </Card>
  );
}

function GoalCard({ title, amount, goal, percentage, tone = "purple" }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#77758A]">{title}</p>
          <p className="mt-3 text-xl font-semibold tracking-tight text-[#24213F]">{amount}</p>
          <p className="mt-1 text-xs text-[#8D8B9E]">of {goal} goal</p>
        </div>
        <Badge className={tone === "blue" ? "bg-[#E8F0FA] text-[#6684B7]" : ""}>
          {percentage}% saved
        </Badge>
      </div>
      <ProgressBar value={percentage} label={`${title} progress`} tone={tone} className="mt-5" />
    </Card>
  );
}

export default function Home() {
  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((item) => (
          <SummaryCard key={item.label} {...item} />
        ))}
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.05fr_1fr]">
        <Card className="relative overflow-hidden bg-gradient-to-br from-[#7566B3] to-[#6658A0] p-6 text-white shadow-[0_12px_30px_rgba(80,67,140,0.16)]">
          <div className="absolute -right-8 -top-10 size-40 rounded-full border-[24px] border-white/10" />
          <div className="relative flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-white/75">Next Payout</p>
              <p className="mt-3 text-3xl font-semibold tracking-tight">₱8,400</p>
            </div>
            <span className="grid size-11 place-items-center rounded-xl bg-white/15">
              <CalendarDays aria-hidden="true" size={20} />
            </span>
          </div>
          <div className="relative mt-6 flex items-center justify-between border-t border-white/15 pt-4 text-sm">
            <span className="text-white/75">Expected date</span>
            <span className="font-medium">December 30, 2026</span>
          </div>
        </Card>

        <Card className="flex flex-col justify-center p-6">
          <div className="flex items-center gap-2">
            <Sparkles aria-hidden="true" className="text-[#7566B3]" size={17} />
            <p className="text-sm font-medium text-[#77758A]">A little progress adds up</p>
          </div>
          <p className="mt-3 max-w-lg text-lg font-semibold leading-7 text-[#24213F]">
            You&apos;re building steady habits, one shift at a time.
          </p>
          <p className="mt-2 text-sm leading-6 text-[#8D8B9E]">
            Keep your work and savings in one place to see how far you&apos;ve come.
          </p>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <GoalCard
          title="Savings Progress"
          amount="₱12,500"
          goal="₱30,000"
          percentage={42}
        />
        <GoalCard
          title="iPhone Savings Progress"
          amount="₱28,000"
          goal="₱55,000"
          percentage={51}
          tone="blue"
        />
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0EFF5] px-5 py-5 sm:px-6">
          <div>
            <h2 className="text-base font-semibold text-[#24213F]">Recent Work Shifts</h2>
            <p className="mt-1 text-sm text-[#8D8B9E]">Your latest logged hours</p>
          </div>
          <Button>
            <Plus aria-hidden="true" size={17} />
            Add Shift
          </Button>
        </div>
        <div className="divide-y divide-[#F3F2F7]">
          {recentShifts.map((shift) => (
            <div
              className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6"
              key={shift.date}
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-[#F5F3FA] text-[#7566B3]">
                  <CalendarDays aria-hidden="true" size={18} />
                </span>
                <div>
                  <p className="text-sm font-medium text-[#34314E]">{shift.date}</p>
                  <p className="mt-0.5 text-xs text-[#9290A1]">{shift.day} · {shift.hours}</p>
                </div>
              </div>
              <p className="text-sm font-semibold text-[#34314E]">{shift.amount}</p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
