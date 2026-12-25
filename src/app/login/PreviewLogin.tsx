import { previewSignIn } from "@/lib/actions";
import { ref } from "@/lib/db/repo";

const ROLE: Record<string, string> = { admin: "Admin", supervisor: "Supervisor", agent: "Agent", front_desk: "Front desk", marketing: "Marketing" };
const ORDER = ["supervisor", "agent", "front_desk", "marketing", "admin"];

export async function PreviewLogin() {
  const people = [...(await ref()).profiles].sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role));
  return (
    <div className="mt-8">
      <p className="border border-line bg-lime/30 px-3 py-2 text-sm">Preview mode: sample data, no database. Pick who to sign in as.</p>
      <ul className="mt-4 border-t border-ink">
        {people.map((p) => (
          <li key={p.id}>
            <form action={previewSignIn.bind(null, p.id)}>
              <button className="flex w-full items-center justify-between border-b border-line py-3.5 text-left hover:bg-raised">
                <span>
                  <span className="index block">{ROLE[p.role]}</span>
                  <span className="font-display text-lg font-semibold tracking-[-0.01em]">{p.full_name}</span>
                </span>
                <span aria-hidden>→</span>
              </button>
            </form>
          </li>
        ))}
      </ul>
    </div>
  );
}
