export type Bilingual = { en: string; lo: string };

export const MESSAGES = {
  listening: { en: "Listening… pause when you're done", lo: "ກຳລັງຟັງຢູ່…" },
  notHeard: { en: "I didn't hear you. Please try again.", lo: "ຂ້ອຍບໍ່ໄດ້ຍິນເຈົ້າ. ກະລຸນາລອງໃໝ່ອີກເທື່ອໜຶ່ງ." },
  microphone: { en: "Please allow the microphone, then try again.", lo: "ກະລຸນາອະນຸຍາດໃຫ້ແອັບນີ້ໃຊ້ໄມໂຄຣໂຟນ, ແລ້ວລອງໃໝ່ອີກຄັ້ງ." },
  offline: { en: "No internet connection. Please check it and try again.", lo: "ບໍ່ມີການເຊື່ອມຕໍ່ອິນເຕີເນັດ. ກະລຸນາກວດສອບ ແລ້ວລອງໃໝ່ອີກຄັ້ງ." },
  tooMany: { en: "Too many tries. Please wait one minute.", lo: "ລອງຫຼາຍເກີນໄປ. ກະລຸນາລໍຖ້າໜຶ່ງນາທີ." },
  noSound: { en: "The sound didn't play. Tap the speaker to hear it.", lo: "ສຽງບໍ່ໄດ້ຫຼິ້ນ. ແຕະປຸ່ມລຳໂພງເພື່ອຟັງ." },
  failed: { en: "Something went wrong. Please try again.", lo: "ມີບາງຢ່າງຜິດພາດ. ກະລຸນາລອງອີກຄັ້ງ." },
} satisfies Record<string, Bilingual>;

export function errorMessage(raw: string): Bilingual {
  if (raw === "I didn't catch that. Try again.") {
    return MESSAGES.notHeard;
  }
  if (raw === "Allow the microphone to use Voice.") {
    return MESSAGES.microphone;
  }
  if (raw.startsWith("Too many requests")) {
    return MESSAGES.tooMany;
  }
  if (/failed to fetch|load failed|networkerror|network request failed/i.test(raw)) {
    return MESSAGES.offline;
  }
  if (raw === "Couldn't play the sound.") {
    return MESSAGES.noSound;
  }
  return MESSAGES.failed;
}
