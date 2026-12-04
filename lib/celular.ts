/**
 * Celular de un paciente de antropometría: se guarda con 10 dígitos, con la
 * característica y sin 0 ni 15 (ej. "3525412345"), que es como ya estaban los
 * clientes del turnero y lo que arma bien el link de WhatsApp (549…).
 *
 * Acepta lo que se suele pegar o tipear (espacios, guiones, paréntesis,
 * "+54 9", un 0 adelante). Si no quedan 10 dígitos devuelve null en vez de
 * adivinar: un "15 412345" sin característica no se puede completar solo.
 */
export function normalizarCelular(entrada: string): string | null {
  let digitos = entrada.replace(/\D/g, "");
  if (digitos.length === 13 && digitos.startsWith("549")) digitos = digitos.slice(3);
  else if (digitos.length === 12 && digitos.startsWith("54")) digitos = digitos.slice(2);
  else if (digitos.length === 11 && digitos.startsWith("0")) digitos = digitos.slice(1);
  return digitos.length === 10 ? digitos : null;
}
