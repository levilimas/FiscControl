/** Tem algo visível e nenhum caractere de controle, que o Postgres recusaria. */
export const VISIBLE_TEXT = /^(?=.*\S)\P{Cc}+$/u;
