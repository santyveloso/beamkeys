import { createContext, useContext } from 'react';
import type { Controller } from '../controller';
import { tr } from '../i18n';
import { useUi } from '../store';

export const AppContext = createContext<Controller | null>(null);
export const useController = () => useContext(AppContext)!;
export const useWords = () => { const lang = useUi((s) => s.lang); return { t: tr(lang), lang }; };
