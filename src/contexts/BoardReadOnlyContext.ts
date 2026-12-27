"use client";

import { createContext, useContext } from 'react';

/**
 * true cuando no hay internet: los botones que cambian una orden se apagan, para que nadie crea que
 * se guardó algo que nunca salió del equipo. Va aparte del SocketContext para que solo se repinten
 * esos botones, y solo cuando se va o vuelve el internet.
 */
const BoardReadOnlyContext = createContext(false);

export const BoardReadOnlyProvider = BoardReadOnlyContext.Provider;
export const useBoardReadOnly = () => useContext(BoardReadOnlyContext);
