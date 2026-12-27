import en_US from "./en-US";
import hr_HR from "./hr-HR";
import fr_FR from "./fr-FR";
import de_DE from "./de-DE";
import pl_PL from "./pl-PL";
import it_IT from "./it-IT";
import sv_SE from "./sv-SE";
import zh_CN from "./zh-CN";
import nl_NL from "./nl-NL";
import cs_CZ from "./cs-CZ";
import fi_FI from "./fi-FI";

export const messages = {
    "en-US": en_US.messages,
    "hr-HR": hr_HR.messages,
    "fr-FR": fr_FR.messages,
    "de-DE": de_DE.messages,
    "pl-PL": pl_PL.messages,
    "it-IT": it_IT.messages,
    "sv-SE": sv_SE.messages,
    "zh-CN": zh_CN.messages,
    "nl-NL": nl_NL.messages,
    "cs-CZ": cs_CZ.messages,
    "fi-FI": fi_FI.messages,
};

// API and router errors are raised outside component setup.
export const activeMessages = () => messages[document.documentElement.lang as keyof typeof messages];
