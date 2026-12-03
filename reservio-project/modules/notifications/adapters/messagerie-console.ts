import type { MessageriePort } from "../ports";

/** Development adapter: prints the message instead of calling Brevo. */
export const messagerieConsole: MessageriePort = {
  async envoyer({ canal, destinataire, sujet, corps }) {
    console.info(`[messagerie ${canal}] → ${destinataire} : ${sujet}\n${corps}`);
  },
};
