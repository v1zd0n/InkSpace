import { art } from './art';

/**
 * A cup of coffee on the desk that tips over a moment after the page opens: it wobbles, and the
 * coffee runs out over the wood into a puddle with a few splashes, which stays there as a stain.
 * Decoration; with less motion, or with "Спри анимациите", the cup simply stands.
 */
export function CoffeeSpill() {
  return (
    <div className="coffee" aria-hidden="true">
      <svg className="coffee__spill" viewBox="0 0 300 220" focusable="false">
        <path
          className="coffee__puddle"
          d="M70 52 C108 40 150 52 170 74 C196 66 236 76 244 104 C252 132 230 150 206 150 C200 176 170 196 138 186 C116 202 80 196 74 172 C50 168 38 142 52 122 C40 100 46 66 70 52 Z"
        />
        <path className="coffee__shine" d="M118 94 C148 86 180 96 196 112" />
        <path className="coffee__shine coffee__shine--small" d="M92 150 C104 160 122 162 132 158" />
        <circle className="coffee__drop" cx="268" cy="72" r="7" />
        <circle className="coffee__drop" cx="238" cy="190" r="5" />
        <circle className="coffee__drop" cx="38" cy="200" r="4" />
        <circle className="coffee__drop" cx="282" cy="132" r="3.5" />
      </svg>
      <img className="coffee__mug" src={art.mug} alt="" width={174} height={167} />
    </div>
  );
}
