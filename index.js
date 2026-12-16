import { Browser } from "happy-dom";
import ical from "ical-generator";
import { TZDate } from "@date-fns/tz";
import { addMinutes } from "date-fns";
import fs from "node:fs";

const timezone = "Europe/London";

const today = TZDate.tz(timezone);

function scrape(page, callback) {
  page
    .querySelectorAll(".tribe-events-calendar-list__event-details")
    .forEach((el) => {
      try {
        const titleEl = el.querySelector("h3 > a");
        const title = titleEl.textContent.trim();
        const url = titleEl.href;
        const description = el
          .querySelector(".tribe-events-calendar-list__event-description")
          ?.textContent?.trim();
        const timeEl = el.querySelector("time");
        const [y, m, d] = timeEl.dateTime.split("-");
        const [_, sh, sm, eh, em] = timeEl.textContent
          .trim()
          .match(/.* @ (\d{1,2}):(\d{2})(?:\s*-\s*(\d{1,2}):(\d{2}))?/);
        // TODO: implement date-ranges and TBD events without a time.
        const start = new TZDate(
          parseInt(y),
          parseInt(m) - 1,
          parseInt(d),
          parseInt(sh),
          parseInt(sm),
          timezone,
        );
        const end =
          eh && em
            ? new TZDate(
                parseInt(y),
                parseInt(m) - 1,
                parseInt(d),
                parseInt(eh),
                parseInt(em),
                timezone,
              )
            : addMinutes(start, 90);
        const soldOut = undefined;
        callback({ title, start, end, url, description, soldOut });
      } catch (e) {
        console.log({ e, html: el.innerHTML });
      }
    });
}

async function main() {
  const calendar = ical({
    name: "Cinema Museum",
  });
  const browser = new Browser({
    settings: {
      disableJavaScriptEvaluation: true,
      disableJavaScriptFileLoading: true,
      disableCSSFileLoading: true,
      disableComputedStyleRendering: true,
      navigation: {
        disableChildPageNavigation: true,
        disableChildFrameNavigation: true,
      },
    },
  });

  const page = browser.newPage();
  let url = "https://cinemamuseum.org.uk/schedule/category/events/";

  while (url) {
    await page.goto(url);
    await page.waitUntilComplete();
    scrape(
      page.mainFrame.document,
      ({ title, start, end, url, description, filmUrl, soldOut }) => {
        calendar.createEvent({
          start,
          end,
          timezone,
          url,
          summary: title,
          description: `${soldOut ? "[sold out]\n\n" : ""}${description}`,
          location: {
            title: "The Cinema Museum",
            // address: "2 Dugard Way, London SE11 4TH",
            // geo: {
            //   lat: ...,
            //   lon: ...,
            // }
          },
        });
      },
    );

    url = page.mainFrame.document.querySelector('a[title="Next Events"]')?.href;
  }

  if (calendar.length() == 0) throw new Error("Calendar was empty");

  const dest = process.argv[2] || "out.ics";
  fs.writeFile(dest, calendar.toString(), (error) => {
    if (error) {
      console.error(error);
    } else {
      console.log(`wrote ${calendar.events().length} events to ${dest}`);
    }
  });

  await browser.close();
}

main();
