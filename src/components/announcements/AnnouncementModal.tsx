"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Announcement } from "@/types/announcements";
import { AnnouncementMarkdown } from "./AnnouncementMarkdown";
// import { VARIANT_STYLES } from "./variants";

interface AnnouncementModalProps {
  announcement: Pick<Announcement, "variant" | "title" | "body" | "imageUrl" | "cta" | "dismissible">;
  open: boolean;
  /** Se llama al cerrarlo por cualquier vía (botón, X, fuera del modal o Escape). */
  onClose: () => void;
  /** Se llama al pulsar el botón de acción; el modal se cierra después. */
  onCta?: () => void;
}

export function AnnouncementModal({ announcement, open, onClose, onCta }: AnnouncementModalProps) {
  const { title, body, imageUrl, cta, dismissible } = announcement;
  const [ratio, setRatio] = useState(16 / 9);
  // const style = VARIANT_STYLES[variant];

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
      // headerIcon={<style.Icon className={`h-8 w-8 ${style.icon}`} />}
      size="md"
      // Si no se puede descartar, solo se cierra con el botón del pie
      hideCloseButton={!dismissible}
      closeOnOutsideClick={dismissible}
      closeOnEscape={dismissible}
      enableDragToDismiss={dismissible}
      // El botón de acción navega: el manejo del "atrás" del modal haría un history.back() al cerrarlo
      handleBackButton={false}
      footer={{
        alignment: "center",
        cancel: cta && dismissible ? { label: "CERRAR" } : false,
        confirm: cta
          ? { label: cta.label.toUpperCase(), onClick: onCta }
          : { label: "ENTENDIDO", onClick: onClose },
      }}
    >
      <div className="flex flex-col gap-4">
        {imageUrl && (
          // El marco toma la proporción de la imagen, acotada entre 9:16 y 16:9; fuera de ese rango se ve completa con bandas
          <div
            className="mx-auto w-full max-h-[60vh] overflow-hidden rounded-xl bg-black/5"
            style={{ aspectRatio: ratio }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt=""
              className="h-full w-full object-contain"
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                if (w && h) setRatio(Math.min(16 / 9, Math.max(9 / 16, w / h)));
              }}
            />
          </div>
        )}
        <AnnouncementMarkdown content={body} />
      </div>
    </Modal>
  );
}
