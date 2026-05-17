export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : '요청 처리 중 문제가 발생했습니다.';
}
