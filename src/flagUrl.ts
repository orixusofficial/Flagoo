export function flagUrl(code: string) {
  return `${import.meta.env.BASE_URL}flags/${code.toLowerCase()}.svg`
}
