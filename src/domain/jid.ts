const LOCAL_PART_END = /[@:]/;

export function jidLocalPart(id: string): string {
  return id.split(LOCAL_PART_END)[0] ?? '';
}

export function jidDigits(id: string): string {
  return jidLocalPart(id).replace(/\D/g, '');
}
