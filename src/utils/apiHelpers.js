export const getErrorMessage = (error, fallbackMessage = 'An error occurred') => {
  if (error.response?.data) {
    const data = error.response.data;

    if (data.error?.code === 'VALIDATION_ERROR' && Array.isArray(data.error?.details)) {
      return data.error.details.map((d) => d.message).join('; ');
    }

    if (data.error?.message) return data.error.message;
    if (data.message) return data.message;
  }
  if (error.message) return error.message;
  return fallbackMessage;
};

export const getErrorCode = (error) => error.response?.data?.error?.code || null;

export const isAuthError = (error) =>
  ['UNAUTHORIZED', 'INVALID_TOKEN', 'TOKEN_EXPIRED'].includes(getErrorCode(error));
