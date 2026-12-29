import type { ProspectBlocks } from "@prepwon/domain";

type Work = NonNullable<ProspectBlocks["proof"]>;

/** Their shop, with their name over the door. */
const Shop = ({ name }: { name: string }) => (
  <div aria-hidden="true" className="flex h-72 flex-col justify-end rounded-2xl bg-brand/10 px-6 pt-6 sm:px-10">
    <div className="mx-auto flex w-full max-w-90 flex-1 flex-col rounded-t-xl bg-white shadow-[0_10px_24px_-14px_rgb(0_0_0/.45)]">
      <span className="grid flex-1 place-items-center rounded-t-xl bg-brand px-4 text-center text-lg leading-tight font-bold break-words text-primary-foreground">{name}</span>
      <span className="grid grid-cols-8">
        {Array.from({ length: 8 }, (_, i) => (
          <span key={i} className={`h-9 rounded-b-full ${i % 2 ? "bg-white shadow-[0_2px_3px_rgb(0_0_0/.15)]" : "bg-hot"}`} />
        ))}
      </span>
      <span className="flex h-32 items-end gap-4 px-5 pt-4">
        <span className="relative mb-4 h-22 flex-1 overflow-hidden rounded-md border-4 border-brand bg-brand/20">
          <span className="absolute -top-4 left-6 h-36 w-5 rotate-25 bg-white/50" />
          <span className="absolute -top-4 left-14 h-36 w-2.5 rotate-25 bg-white/50" />
        </span>
        <span className="relative flex h-full w-18 justify-center rounded-t-md bg-brand pt-4">
          <span className="h-6 rounded-sm bg-white px-2 text-sm leading-6 font-bold">Open</span>
          <span className="absolute right-2 bottom-10 size-2.5 rounded-full bg-hot" />
        </span>
      </span>
    </div>
    <span className="-mx-6 h-2 rounded-b-2xl bg-brand sm:-mx-10" />
  </div>
);

/** One example of such work beside a picture of the business, always with whose work it was. */
export const Proof = ({ proof }: { proof: Work }) => (
  <figure className="mt-7 mb-0 ml-0 grid gap-6 md:grid-cols-2 md:items-center md:gap-12">
    <Shop name={proof.business} />
    <div className="min-w-0 text-lg">
      <p className="m-0 text-3xl leading-tight font-extrabold tracking-tight break-words text-brand-text md:text-4xl">{proof.result}</p>
      <strong className="mt-4 block break-words">{proof.business}</strong>
      <p className="mt-1 mb-0 break-words text-muted-foreground">{proof.did}</p>
      <figcaption className="mt-3">
        {proof.own ? "Our own work. " : `Published by ${proof.publisher}. This was not our work. `}
        {proof.url && (
          <a href={proof.url} target="_blank" rel="noreferrer noopener" className="font-semibold text-brand-text underline underline-offset-4">
            Read The Case Study
          </a>
        )}
      </figcaption>
    </div>
  </figure>
);
