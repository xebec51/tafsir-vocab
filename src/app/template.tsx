import CourseSearch from "@/components/CourseSearch";
import { BookmarkProvider } from "@/components/WordBookmark";

export default function Template({ children }: { children: React.ReactNode }) {
  return <BookmarkProvider><CourseSearch />{children}</BookmarkProvider>;
}
