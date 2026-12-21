import { redirect } from "next/navigation";

// The pieces are shown in the Lab gallery now; this old index sends people there.
export default function Page() {
  redirect("/?kind=lib");
}
