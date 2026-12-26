import { redirect } from "next/navigation";

export default function WeakWordsPage() {
  redirect("/review?scope=weak-list");
}
