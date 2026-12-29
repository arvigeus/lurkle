import { gzipSync, strToU8 } from "fflate";
import { expect, it } from "vite-plus/test";
import { readGuide, schedule, xmlTime } from "./xmltv";

const now = Date.UTC(2026, 4, 9, 22, 30);
function compressed(xml: string) {
  const data = gzipSync(strToU8(xml));
  return new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      for (let i = 0; i < data.length; i += 17) controller.enqueue(data.slice(i, i + 17));
      controller.close();
    },
  });
}
it("interprets XMLTV offsets across local date boundaries", () => {
  expect(xmlTime("20260510000000 +0130")).toBe(now);
  expect(xmlTime("202605091730 -0500")).toBe(now);
  expect(xmlTime("20260509223000")).toBe(now);
  expect(xmlTime("bad")).toBeNaN();
});
it("indexes real airings by feed, excluding past, incomplete and duplicate slots", async () => {
  const guide = await readGuide(
    compressed(`<?xml version="1.0"?><tv>
 <channel id="Empty.us@East"><display-name>Empty</display-name></channel>
 <programme channel="News.us@East" start="20260509230000 +0000" stop="20260510000000 +0000"><title>Later</title></programme>
 <programme start="20260509220000 +0000" stop="20260509230000 +0000" channel="News.us@East"><title lang="en">News &amp; weather</title><sub-title>Headlines</sub-title><desc><![CDATA[Forecast]]></desc></programme>
 <programme channel="News.us@East" start="20260509230000" stop="20260510000000"><title>Repeat</title></programme>
 <programme channel="News.us@West" start="20260509210000" stop="20260509223000"><title>Past</title></programme>
 <programme channel="News.us@West" start="20260509220000"><title>No stop</title></programme>
 </tv>`),
    now,
  );
  expect(guide.size).toBe(1);
  const rows = schedule([guide], "News.us", "East", now);
  expect(rows?.map((x) => x.title)).toEqual(["News & weather", "Later"]);
  expect(rows?.[0]).toMatchObject({ subtitle: "Headlines", description: "Forecast" });
  expect(schedule([guide], "News.us", "West", now)).toBeUndefined();
  expect(schedule([guide], "News.us", undefined, now)).toBeUndefined();
  expect(schedule([guide], "News.us", "East", now + 5400000)).toBeUndefined();
});
it("rejects truncated XML", async () => {
  await expect(readGuide(compressed("<tv>"), now)).rejects.toThrow();
});
