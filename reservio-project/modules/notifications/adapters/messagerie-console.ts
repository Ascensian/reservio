import { newId } from "../../shared/kernel";
import type { MessageriePort } from "../ports";

/** Development adapter: logs the email to the console instead of sending it. */
export const messagerieConsole: MessageriePort = {
  async envoyer({ destinataire, sujet }) {
    console.info(`[messagerie] → ${destinataire} : ${sujet}`);
    return { messageId: newId("msg") };
  },
};
