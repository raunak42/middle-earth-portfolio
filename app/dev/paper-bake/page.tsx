import { notFound } from "next/navigation";
import Bake from "./Bake";

// Dev only: prints a paper scene into atlases (scripts/bake-paper.mjs drives it and saves public/paper/<scene>/).
export default function Page() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Bake />;
}
