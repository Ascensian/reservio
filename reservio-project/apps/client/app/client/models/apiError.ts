export class ApiErreur extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiErreur";
  }
}

export const messageErreur = (err: unknown) =>
  err instanceof ApiErreur ? err.message : "Une erreur est survenue. Réessayez.";
