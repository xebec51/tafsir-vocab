import { redirect } from "next/navigation";

export const metadata = { title: "Weak words" };

export default function WeakWordsPage() {
  redirect("/review?scope=weak-list");
}
