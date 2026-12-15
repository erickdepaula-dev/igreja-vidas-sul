"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  /** Conteúdo do botão antes de confirmar (texto ou ícone). */
  children: ReactNode;
  /** Texto do botão que executa, ex.: "Apagar". */
  confirmar: string;
  /** Pergunta curta mostrada no segundo passo, ex.: "Apagar este lançamento?". */
  pergunta: string;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
  /** Em linhas de lista: esconde a pergunta (fica só para leitor de tela) e não quebra linha. */
  compacto?: boolean;
  /** Sem onConfirmar, o botão de confirmar envia o formulário em volta (Server Action). */
  onConfirmar?: () => void;
};

const ESPERA_MS = 6_000;

/**
 * Ação destrutiva em dois toques, sem modal: o primeiro mostra a pergunta,
 * o segundo executa. Volta sozinho depois de alguns segundos ou com Esc.
 */
export function ConfirmarAcao({ children, confirmar, pergunta, className, ariaLabel, disabled, compacto, onConfirmar }: Props) {
  const [aberto, setAberto] = useState(false);
  const botaoConfirmar = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!aberto) return;
    botaoConfirmar.current?.focus();
    const tempo = setTimeout(() => setAberto(false), ESPERA_MS);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    window.addEventListener("keydown", esc);
    return () => { clearTimeout(tempo); window.removeEventListener("keydown", esc); };
  }, [aberto]);

  if (!aberto) {
    return (
      <button type="button" aria-label={ariaLabel} disabled={disabled} onClick={() => setAberto(true)} className={className}>
        {children}
      </button>
    );
  }

  return (
    <span role="group" aria-label={pergunta} className={`animar-surgir flex items-center justify-end gap-2 ${compacto ? "shrink-0" : "flex-wrap"}`}>
      <span className={compacto ? "sr-only" : "text-sm text-texto"} aria-live="polite">{pergunta}</span>
      <button type="button" onClick={() => setAberto(false)} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-suave hover:text-texto">
        Cancelar
      </button>
      <button
        ref={botaoConfirmar}
        type={onConfirmar ? "button" : "submit"}
        onClick={onConfirmar ? () => { setAberto(false); onConfirmar(); } : undefined}
        className="pressionavel min-h-11 rounded-lg bg-erro px-3 text-sm font-bold text-fundo"
      >
        {confirmar}
      </button>
    </span>
  );
}
