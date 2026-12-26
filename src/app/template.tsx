import { BookmarkProvider } from "@/components/WordBookmark";

export default function Template({ children }: { children: React.ReactNode }) {
  return <BookmarkProvider>{children}</BookmarkProvider>;
}
