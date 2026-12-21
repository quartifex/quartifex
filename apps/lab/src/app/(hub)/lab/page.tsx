import { redirect } from "next/navigation";

// The gallery that lived here is now the library on the home page.
export default function LabPage() {
  redirect("/?kind=lib");
}
