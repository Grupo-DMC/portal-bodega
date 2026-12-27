import { redirect } from "next/navigation";

/** Como en la demo: una dirección que no existe lleva a Inicio. */
export default function Page() {
  redirect("/");
}
