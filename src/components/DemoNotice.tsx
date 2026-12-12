import Link from "next/link";

export function DemoNotice() {
  return (
    <div role="status" className="bg-[#171717] px-4 py-4 text-center text-sm text-amber-300">
      Live listings unavailable · Sample event only · DEMO — NOT VALID FOR ENTRY{" "}
      <Link className="ml-3 font-semibold underline" href="/demo">
        Try seat selection and checkout
      </Link>
    </div>
  );
}
