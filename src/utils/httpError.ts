/** Error de la API que conserva el código, para distinguir «no tienes permiso» de «no hubo red» */
export class HttpError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export const isAccessDenied = (error: unknown) =>
  error instanceof HttpError && (error.status === 401 || error.status === 403);

/** fetch lanza TypeError cuando la petición no llegó al servidor; Firebase usa su propio código */
export const isNetworkError = (error: unknown) =>
  error instanceof TypeError || (error as { code?: string } | null)?.code === 'auth/network-request-failed';
