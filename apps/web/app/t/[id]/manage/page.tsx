import { ManageView } from "./ManageView";

export default async function ManagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ManageView tournamentId={id} />;
}

export const dynamic = "force-dynamic";
export const metadata = { title: "Manage tournament — Apna11 Sports" };
