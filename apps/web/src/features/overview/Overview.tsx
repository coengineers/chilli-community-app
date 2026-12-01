import { brand } from "../../brand";
import { HomeWeek } from "../weeks/HomeWeek";

export function Overview() {
  return (
    <>
      <header className="page-heading">
        <h1>{brand.homeHeading}</h1>
        <p>{brand.homeDescription}</p>
      </header>
      <HomeWeek />
    </>
  );
}
