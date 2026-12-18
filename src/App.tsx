/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GameCanvas } from './components/GameCanvas.tsx';
import { UniversalTranslatorProvider } from './components/UniversalTranslator.tsx';

export default function App() {
  return (
    <UniversalTranslatorProvider>
      <main className="w-full min-h-screen bg-black flex flex-col justify-between text-stone-100">
        <GameCanvas />
      </main>
    </UniversalTranslatorProvider>
  );
}
