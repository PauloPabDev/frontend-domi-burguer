"use client";

import { useState } from "react";
import { Download, Ellipsis, Share, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FloatingPrompt } from "@/components/prompts/FloatingPrompt";
import { useDismissal, usePromptSlot } from "@/hooks/usePromptSlot";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { track, trackPrompt } from "@/utils/analytics";

// Pasos con los nombres que usa el iPhone en español de Latinoamérica.
const IOS_STEPS = (
  <ol className="mt-1 list-decimal space-y-1.5 pl-4">
    <li>
      Toca <Share className="inline w-4 h-4 -mt-1" aria-hidden /> <strong>Compartir</strong>. Si no lo ves, toca
      primero <Ellipsis className="inline w-4 h-4" role="img" aria-label="los tres puntos" /> junto a la dirección.
    </li>
    <li>
      Baja y elige <SquarePlus className="inline w-4 h-4 -mt-1" aria-hidden /> <strong>Agregar a Inicio</strong>.
    </li>
    <li>
      Toca <strong>Agregar</strong>.
    </li>
  </ol>
);

export function InstallBanner() {
  const { isInstallable, isInstalled, needsManualInstall, installApp } = usePWAInstall();
  const [dismissed, dismiss] = useDismissal("pwa-banner-dismissed", 7);
  // Safari no avisa si la app quedó instalada: a quien ya vio los pasos no se le insiste cada semana.
  const [stepsDone, finishSteps] = useDismissal("pwa-ios-steps-done", 90);
  const [showSteps, setShowSteps] = useState(false);
  const eligible = needsManualInstall ? !stepsDone : isInstallable && !isInstalled;
  const visible = usePromptSlot("install", eligible && !dismissed);

  const handleClose = () => {
    trackPrompt("install", "dismissed");
    dismiss();
  };

  const handleInstall = async () => {
    track("pwa_install_clicked");
    if (needsManualInstall) {
      setShowSteps(true);
      return;
    }
    if (await installApp()) {
      track("pwa_installed");
      trackPrompt("install", "accepted");
      dismiss();
    }
  };

  const handleStepsDone = () => {
    trackPrompt("install", "accepted", "ios-steps");
    finishSteps();
  };

  if (!visible) return null;

  return (
    <FloatingPrompt
      title="Instala Domi Burguer"
      description={showSteps ? IOS_STEPS : "Accede rápido y ordena sin abrir el navegador."}
      onClose={handleClose}
      actions={
        showSteps ? (
          <Button onClick={handleStepsDone} variant="primary" size="sm">
            Listo
          </Button>
        ) : (
          <Button onClick={handleInstall} variant="primary" size="sm" leftIcon={<Download className="w-4 h-4" />}>
            Instalar
          </Button>
        )
      }
    />
  );
}
