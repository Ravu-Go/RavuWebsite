import workshopImg from "../../imgs/fundRepairShop1.jpg";

/**
 * Sign-in and sign-up pages: the form on one half, a full-height photo on the other.
 * Below lg the photo is dropped and the form takes the width.
 *
 * Pass `aside` to put your own panel on the left instead of the photo
 * (the sign-in road). On phones it becomes a short band above the form.
 */
export default function AuthSplit({ children, aside = null }) {
    if (aside) {
        return (
            <section className="ravu-auth bg-white [color-scheme:light] lg:grid lg:min-h-[calc(100svh-4.5rem)] lg:grid-cols-2">
                <div className="relative h-[270px] sm:h-[300px] lg:h-auto">
                    <div className="h-full lg:sticky lg:top-[4.5rem] lg:h-[calc(100svh-4.5rem)]">{aside}</div>
                </div>
                <div className="flex justify-center px-5 pt-9 pb-24 sm:px-8 sm:pt-12 lg:items-center lg:px-12 lg:py-16 xl:px-20">
                    <div className="w-full max-w-md">{children}</div>
                </div>
            </section>
        );
    }

    return (
        <section className="bg-white lg:grid lg:min-h-[calc(100svh-4.5rem)] lg:grid-cols-2">
            <div className="flex justify-center px-5 py-12 sm:px-8 sm:py-16 lg:items-center lg:px-12 lg:py-16 xl:px-20">
                <div className="w-full max-w-md">{children}</div>
            </div>

            <div className="relative hidden lg:block">
                <div className="sticky top-[4.5rem] h-[calc(100svh-4.5rem)]">
                    <img
                        src={workshopImg}
                        alt="Mechanics at a RAVU partner workshop servicing a member's motorcycle"
                        decoding="async"
                        className="h-full w-full object-cover object-[35%_center]"
                    />
                </div>
            </div>
        </section>
    );
}
