import { APP_NAME, WEBAPP_URL } from "@calcom/lib/constants";
import type { EmailBrand } from "@calcom/types/Calendar";

import Row from "./Row";

const font = "Roboto, Helvetica, sans-serif";

/** The account's logo and name above the email card, in place of Calla's. */
export const EmailBrandHeader = ({ brand }: { brand: EmailBrand }) => (
  <div style={{ margin: "0px auto", maxWidth: 600 }}>
    <Row align="center" border="0" style={{ width: "100%" }}>
      <td align="center" style={{ padding: "32px 25px 20px 25px", textAlign: "center" }}>
        <a href={brand.bookerUrl} target="_blank" rel="noreferrer" style={{ textDecoration: "none" }}>
          {brand.logoUrl && (
            <img
              src={brand.logoUrl}
              width="48"
              height="48"
              alt=""
              style={{
                display: "block",
                margin: "0 auto 10px auto",
                width: "48px",
                height: "48px",
                borderRadius: "12px",
                border: "0",
                outline: "none",
              }}
            />
          )}
          <span
            style={{
              fontFamily: font,
              fontSize: "18px",
              fontWeight: 700,
              lineHeight: "24px",
              color: brand.color,
            }}>
            {brand.name}
          </span>
        </a>
      </td>
    </Row>
  </div>
);

/** The account's name and booking domain under the card, with a small Calla line unless branding is hidden. */
export const EmailBrandFooter = ({ brand, hideCalla }: { brand: EmailBrand; hideCalla?: boolean }) => (
  <div style={{ margin: "0px auto", maxWidth: 600 }}>
    <Row align="center" border="0" style={{ width: "100%" }}>
      <td align="center" style={{ padding: "24px 25px 8px 25px", textAlign: "center" }}>
        <p style={{ margin: 0, fontFamily: font, fontSize: "14px", lineHeight: "20px", color: "#4B5563" }}>
          <a href={brand.bookerUrl} target="_blank" rel="noreferrer" style={{ color: brand.color, fontWeight: 500 }}>
            {brand.name}
          </a>
          <span style={{ color: "#9CA3AF" }}> · {brand.hostname}</span>
        </p>
        {!hideCalla && (
          <p style={{ margin: "8px 0 0 0", fontFamily: font, fontSize: "12px", lineHeight: "16px", color: "#9CA3AF" }}>
            Scheduling by{" "}
            <a href={WEBAPP_URL} target="_blank" rel="noreferrer" style={{ color: "#9CA3AF" }}>
              {APP_NAME}
            </a>
          </p>
        )}
      </td>
    </Row>
  </div>
);
