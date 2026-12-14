import { redirect } from "next/navigation";

/** Avisos agora ficam dentro de WhatsApp e IA (área do pastor). */
export default function Avisos() {
  redirect("/whatsapp?aba=avisos");
}
