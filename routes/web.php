<?php

use App\Http\Controllers\AccountController;
use App\Http\Controllers\AdminOrderController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BenefitsController;
use App\Http\Controllers\BusinessTypeController;
use App\Http\Controllers\GoogleAuthController;
use App\Http\Controllers\MobileAppController;
use App\Http\Controllers\OfferingReviewController;
use App\Http\Controllers\PartnerBusinessController;
use App\Http\Controllers\PartnerCustomerController;
use App\Http\Controllers\PartnerDeletionController;
use App\Http\Controllers\PartnerLicenceReviewController;
use App\Http\Controllers\PartnerOfferController;
use App\Http\Controllers\PartnerOfferingController;
use App\Http\Controllers\PartnerPortalController;
use App\Http\Controllers\PartnerReportController;
use App\Http\Controllers\PartnerReturnReviewController;
use App\Http\Controllers\PartnerSessionController;
use App\Http\Controllers\PartnerTeamController;
use App\Http\Controllers\PartnerTransactionController;
use App\Http\Controllers\SuperAdminController;
use App\Http\Middleware\EnsurePartnerPortalUser;
use App\Http\Middleware\EnsurePasswordChanged;
use App\Http\Middleware\EnsureSuperAdmin;
use App\Models\ActivityLog;
use App\Notifications\PartnerPortalNotification;
use App\Services\SiteContentService;
use Illuminate\Foundation\Auth\EmailVerificationRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;

// Public marketing pages render CMS-managed content (published, or drafts while a super admin previews).
$contentPage = fn (string $component, string $key) => fn (Request $request, SiteContentService $content) => Inertia::render($component, [
    'content' => $content->forRequest($key, $request),
]);

Route::get('/', $contentPage('Website/Home', 'home'))->name('home');
Route::get('/about-ravu', $contentPage('Website/AboutRavu', 'about'))->name('about-ravu');
Route::get('/membership', $contentPage('Website/Membership', 'membership'))->name('membership');
Route::get('/benefits/businesses/{business}/logo', [BenefitsController::class, 'logo'])->whereNumber('business')->middleware('throttle:240,1')->name('benefits.businesses.logo');
Route::get('/benefits/offerings/{offering}/image', [BenefitsController::class, 'image'])->whereNumber('offering')->middleware('throttle:240,1')->name('benefits.offerings.image');
Route::get('/partners', $contentPage('Website/Partners', 'partners'))->name('partners');
Route::get('/support', $contentPage('Website/Support', 'support'))->name('support');

// Pages taken off the site: old links land on Membership.
foreach (['/for-riders', '/benefits', '/how-it-works'] as $removed) {
    Route::permanentRedirect($removed, '/membership');
}

// A web address pasted after the site's own ("/https:/partners") opens the page it names.
Route::get('/{scheme}:/{path?}', fn (string $scheme, string $path = '') => redirect('/'.ltrim($path, '/'), 301))
    ->where(['scheme' => 'https?', 'path' => '.*']);

// Riders chat with RAVU on WhatsApp about membership. The number is the
// one set for the chat button (global.chat); without one, send them to Support.
Route::get('/join', function (SiteContentService $content) {
    $number = preg_replace('/\D+/', '', (string) ($content->published('global')['chat']['whatsappNumber'] ?? ''));

    if ($number === '') {
        return redirect()->route('support');
    }

    return Inertia::location('https://wa.me/'.$number.'?text='.rawurlencode('Hello RAVU, I would like to register my interest in RAVU membership.'));
})->name('join');

Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login')->name('login.submit');
Route::post('/logout', [AuthController::class, 'logout'])->middleware('auth')->name('logout');
Route::post('/login/forget-profile', [AuthController::class, 'forgetProfile'])->name('login.forget-profile');

// Partner sign-up: account details, then the code sent by WhatsApp or email.
Route::get('/register', [AuthController::class, 'showRegister'])->name('register');
Route::post('/register/account', [AuthController::class, 'startSignup'])->middleware('throttle:register')->name('register.account');
Route::post('/register/verify', [AuthController::class, 'verifySignup'])->middleware('throttle:20,1')->name('register.verify');
Route::post('/register/resend', [AuthController::class, 'resendSignupCode'])->middleware('throttle:6,1')->name('register.resend');
Route::post('/register/restart', [AuthController::class, 'restartSignup'])->name('register.restart');

Route::get('/password/forgot', [AuthController::class, 'showForgotPassword'])->name('password.request');
Route::post('/password/forgot', [AuthController::class, 'sendResetLink'])->middleware('throttle:6,1')->name('password.email');
Route::get('/password/reset/{token}', [AuthController::class, 'showResetPassword'])->name('password.reset');
Route::post('/password/reset', [AuthController::class, 'resetPassword'])->middleware('throttle:6,1')->name('password.update');

Route::middleware('auth')->group(function () {
    Route::get('/email/verify', fn () => Inertia::render('Website/VerifyEmail', ['status' => session('status')]))
        ->name('verification.notice');
    Route::get('/email/verify/{id}/{hash}', function (EmailVerificationRequest $request) {
        if ($request->user()->hasVerifiedEmail()) {
            return redirect('/partner-dashboard');
        }

        $request->fulfill();
        $request->user()->notify(new PartnerPortalNotification('Email verified', 'Your email address is verified.'));

        return redirect('/partner-dashboard')->with('success', 'Email verified.');
    })->middleware(['signed', 'throttle:6,1'])->name('verification.verify');
    Route::post('/email/verification-notification', function (Request $request) {
        if ($request->user()->hasVerifiedEmail()) {
            return redirect('/partner-dashboard');
        }

        $request->user()->sendEmailVerificationNotification();
        ActivityLog::record('auth', 'verification_email_sent');

        return back()->with('status', 'A new verification link has been sent to your email address.');
    })->middleware('throttle:6,1')->name('verification.send');
});

Route::get('/auth/google/redirect', [GoogleAuthController::class, 'redirect'])->name('auth.google.redirect');
Route::get('/auth/google/callback', [GoogleAuthController::class, 'callback'])->name('auth.google.callback');

// Keeps a signed-in session alive while the visitor is using the page (see SessionTimeout.jsx).
// Session checks, including the idle timeout, run first, so an expired session cannot be revived.
Route::post('/session/keep-alive', fn () => response()->noContent())->middleware('auth')->name('session.keep-alive');

// Partner portal: RAVU app accounts with the partner (merchant) role.
Route::middleware(['auth', EnsurePartnerPortalUser::class])->group(function () {
    Route::post('/partner/session/keep-alive', fn () => response()->noContent())->name('partner.session.keep-alive');
    Route::get('/partner-dashboard', [PartnerPortalController::class, 'index'])->name('partner-dashboard');
    Route::get('/partner-portal', [PartnerPortalController::class, 'index'])->name('partner-portal');
    Route::patch('/partner/account', [PartnerPortalController::class, 'saveAccount'])->name('partner.account.update');
    Route::delete('/partner/account', [PartnerDeletionController::class, 'destroyAccount'])->middleware('throttle:6,1')->name('partner.account.destroy');
    Route::post('/partner/members/verify', [PartnerPortalController::class, 'verifyMember'])->middleware('throttle:30,1')->name('partner.members.verify');
    // Business registration: details and branches in the RAVU app's shops tables, documents on the website.
    Route::delete('/partner/business', [PartnerDeletionController::class, 'destroyBusiness'])->middleware('throttle:6,1')->name('partner.business.destroy');
    Route::post('/partner/business', [PartnerBusinessController::class, 'save'])->middleware('throttle:20,1')->name('partner.business.save');
    Route::put('/partner/business/branches', [PartnerBusinessController::class, 'saveLocations'])->middleware('throttle:20,1')->name('partner.business.branches');
    Route::post('/partner/business/logo', [PartnerBusinessController::class, 'uploadLogo'])->middleware('throttle:20,1')->name('partner.business.logo.upload');
    Route::delete('/partner/business/logo', [PartnerBusinessController::class, 'destroyLogo'])->middleware('throttle:20,1')->name('partner.business.logo.destroy');
    Route::get('/partner/business/logo', [PartnerBusinessController::class, 'showLogo'])->name('partner.business.logo.show');
    Route::post('/partner/business/documents/{type}', [PartnerBusinessController::class, 'upload'])->middleware('throttle:20,1')->name('partner.business.documents.upload');
    Route::get('/partner/business/documents/{type}', [PartnerBusinessController::class, 'show'])->name('partner.business.documents.show');
    Route::post('/partner/business/branches/{location}/licence', [PartnerBusinessController::class, 'uploadBranchLicence'])->whereNumber('location')->middleware('throttle:20,1')->name('partner.business.branches.licence.upload');
    Route::get('/partner/business/branches/{location}/licence', [PartnerBusinessController::class, 'showBranchLicence'])->whereNumber('location')->name('partner.business.branches.licence.show');
    Route::get('/partner/notifications/latest', [PartnerPortalController::class, 'latestNotifications'])->middleware('throttle:30,1')->name('partner.notifications.latest');
    Route::post('/partner/notifications/read-all', [PartnerPortalController::class, 'markAllNotificationsRead'])->name('partner.notifications.read-all');
    Route::put('/partner/notification-preferences', [PartnerPortalController::class, 'updateNotificationPreferences'])->middleware('throttle:20,1')->name('partner.notification-preferences');
    Route::post('/partner/notifications/{notification}/read', [PartnerPortalController::class, 'markNotificationRead'])->name('partner.notifications.read');

    // Partner ending their own device sessions.
    Route::delete('/partner/sessions/others', [PartnerSessionController::class, 'destroyOthers'])->name('partner.sessions.others');
    Route::delete('/partner/sessions/{key}', [PartnerSessionController::class, 'destroy'])->name('partner.sessions.destroy');

    // My Offerings: the business's products and services, each reviewed by RAVU on its own.
    Route::post('/partner/offerings', [PartnerOfferingController::class, 'store'])->middleware('throttle:30,1')->name('partner.offerings.store');
    Route::post('/partner/offerings/{offering}', [PartnerOfferingController::class, 'update'])->whereNumber('offering')->middleware('throttle:30,1')->name('partner.offerings.update');
    Route::post('/partner/offerings/{offering}/archive', [PartnerOfferingController::class, 'archive'])->whereNumber('offering')->middleware('throttle:30,1')->name('partner.offerings.archive');
    Route::post('/partner/offerings/{offering}/restore', [PartnerOfferingController::class, 'restore'])->whereNumber('offering')->middleware('throttle:30,1')->name('partner.offerings.restore');
    Route::get('/partner/offerings/{offering}/image', [PartnerOfferingController::class, 'image'])->whereNumber('offering')->name('partner.offerings.image');

    Route::get('/partner/offers/code', [PartnerOfferController::class, 'preview'])->middleware('throttle:60,1')->name('partner.offers.code');
    Route::post('/partner/offers', [PartnerOfferController::class, 'store'])->middleware('throttle:10,1')->name('partner.offers.store');
    Route::post('/partner/offers/{offer}/withdraw', [PartnerOfferController::class, 'withdraw'])->whereNumber('offer')->middleware('throttle:20,1')->name('partner.offers.withdraw');
    Route::put('/partner/offers/{offer}', [PartnerOfferController::class, 'update'])->whereNumber('offer')->middleware('throttle:20,1')->name('partner.offers.update');
    Route::delete('/partner/offers/{offer}', [PartnerOfferController::class, 'destroy'])->whereNumber('offer')->middleware('throttle:20,1')->name('partner.offers.destroy');
    // A partner pauses or disables their own live offer; members cannot use it until it is resumed or turned back on.
    foreach (['pause', 'resume', 'disable', 'reactivate'] as $action) {
        Route::post("/partner/offers/{offer}/{$action}", [PartnerOfferController::class, $action])->whereNumber('offer')->middleware('throttle:20,1')->name("partner.offers.{$action}");
    }

    // Orders & Transactions: product orders, service bookings and benefit redemptions (JSON for the portal).
    Route::get('/partner/transactions', [PartnerTransactionController::class, 'index'])->middleware('throttle:120,1')->name('partner.transactions.index');
    Route::post('/partner/transactions/orders', [PartnerTransactionController::class, 'storeOrder'])->middleware('throttle:30,1')->name('partner.transactions.orders.store');
    Route::post('/partner/transactions/bookings', [PartnerTransactionController::class, 'storeBooking'])->middleware('throttle:30,1')->name('partner.transactions.bookings.store');
    Route::get('/partner/transactions/{transaction}', [PartnerTransactionController::class, 'show'])->whereNumber('transaction')->middleware('throttle:120,1')->name('partner.transactions.show');
    Route::post('/partner/transactions/{transaction}/status', [PartnerTransactionController::class, 'status'])->whereNumber('transaction')->middleware('throttle:60,1')->name('partner.transactions.status');
    Route::post('/partner/transactions/{transaction}/delivery-code', [PartnerTransactionController::class, 'deliveryCode'])->whereNumber('transaction')->middleware('throttle:10,1')->name('partner.transactions.delivery-code');
    Route::post('/partner/transactions/{transaction}/driver', [PartnerTransactionController::class, 'requestDriver'])->whereNumber('transaction')->middleware('throttle:30,1')->name('partner.transactions.driver');
    Route::post('/partner/transactions/{transaction}/driver/cancel', [PartnerTransactionController::class, 'cancelDriver'])->whereNumber('transaction')->middleware('throttle:30,1')->name('partner.transactions.driver.cancel');
    Route::post('/partner/transactions/{transaction}/driver/code', [PartnerTransactionController::class, 'renewDriverCode'])->whereNumber('transaction')->middleware('throttle:30,1')->name('partner.transactions.driver.code');
    Route::post('/partner/transactions/{transaction}/driver/cash', [PartnerTransactionController::class, 'driverCash'])->whereNumber('transaction')->middleware('throttle:30,1')->name('partner.transactions.driver.cash');
    Route::post('/partner/transactions/{transaction}/schedule', [PartnerTransactionController::class, 'schedule'])->whereNumber('transaction')->middleware('throttle:60,1')->name('partner.transactions.schedule');
    Route::post('/partner/transactions/{transaction}/quotation', [PartnerTransactionController::class, 'quotation'])->whereNumber('transaction')->middleware('throttle:60,1')->name('partner.transactions.quotation');
    Route::post('/partner/transactions/{transaction}/quotation/decision', [PartnerTransactionController::class, 'quotationDecision'])->whereNumber('transaction')->middleware('throttle:60,1')->name('partner.transactions.quotation.decision');
    Route::post('/partner/transactions/{transaction}/payments', [PartnerTransactionController::class, 'payment'])->whereNumber('transaction')->middleware('throttle:60,1')->name('partner.transactions.payments.store');
    Route::post('/partner/transactions/{transaction}/payments/{payment}/void', [PartnerTransactionController::class, 'voidPayment'])->whereNumber(['transaction', 'payment'])->middleware('throttle:30,1')->name('partner.transactions.payments.void');
    Route::get('/partner/returns', [PartnerReturnReviewController::class, 'returns'])->middleware('throttle:120,1')->name('partner.returns.index');
    Route::post('/partner/returns', [PartnerReturnReviewController::class, 'storeReturn'])->middleware('throttle:30,1')->name('partner.returns.store');
    Route::get('/partner/returns/options/{transaction}', [PartnerReturnReviewController::class, 'returnOptions'])->whereNumber('transaction')->middleware('throttle:120,1')->name('partner.returns.options');
    Route::get('/partner/returns/{return}', [PartnerReturnReviewController::class, 'showReturn'])->whereNumber('return')->middleware('throttle:120,1')->name('partner.returns.show');
    Route::post('/partner/returns/{return}/status', [PartnerReturnReviewController::class, 'returnStatus'])->whereNumber('return')->middleware('throttle:60,1')->name('partner.returns.status');
    Route::post('/partner/returns/{return}/refund', [PartnerReturnReviewController::class, 'refund'])->whereNumber('return')->middleware('throttle:30,1')->name('partner.returns.refund');
    Route::get('/partner/reviews', [PartnerReturnReviewController::class, 'reviews'])->middleware('throttle:120,1')->name('partner.reviews.index');
    Route::post('/partner/reviews/{review}/response', [PartnerReturnReviewController::class, 'respond'])->whereNumber('review')->middleware('throttle:30,1')->name('partner.reviews.respond');
    Route::post('/partner/reviews/{review}/report', [PartnerReturnReviewController::class, 'report'])->whereNumber('review')->middleware('throttle:10,1')->name('partner.reviews.report');
    Route::get('/partner/customers', [PartnerCustomerController::class, 'index'])->middleware('throttle:120,1')->name('partner.customers.index');
    Route::get('/partner/customers/{customer}', [PartnerCustomerController::class, 'show'])->where('customer', '[A-Za-z0-9-]{1,20}')->middleware('throttle:120,1')->name('partner.customers.show');
    Route::get('/partner/team', [PartnerTeamController::class, 'index'])->middleware('throttle:120,1')->name('partner.team.index');
    Route::post('/partner/team', [PartnerTeamController::class, 'store'])->middleware('throttle:20,1')->name('partner.team.store');
    Route::put('/partner/team/{member}', [PartnerTeamController::class, 'update'])->whereNumber('member')->middleware('throttle:30,1')->name('partner.team.update');
    Route::post('/partner/team/{member}/status', [PartnerTeamController::class, 'status'])->whereNumber('member')->middleware('throttle:30,1')->name('partner.team.status');
    Route::get('/partner/reports', [PartnerReportController::class, 'report'])->middleware('throttle:60,1')->name('partner.reports');
    Route::get('/partner/revenue', [PartnerReportController::class, 'revenue'])->middleware('throttle:60,1')->name('partner.revenue');
    Route::get('/partner/revenue/transactions', [PartnerReportController::class, 'revenueTransactions'])->middleware('throttle:60,1')->name('partner.revenue.transactions');
    Route::get('/partner/revenue/statement', [PartnerReportController::class, 'revenueStatement'])->middleware('throttle:20,1')->name('partner.revenue.statement');
    Route::get('/partner/payment-methods', [PartnerReportController::class, 'methods'])->middleware('throttle:120,1')->name('partner.payment-methods.index');
    Route::post('/partner/payment-methods', [PartnerReportController::class, 'storeMethod'])->middleware('throttle:30,1')->name('partner.payment-methods.store');
    Route::put('/partner/payment-methods/{method}', [PartnerReportController::class, 'updateMethod'])->whereNumber('method')->middleware('throttle:30,1')->name('partner.payment-methods.update');
    Route::post('/partner/payment-methods/{method}/status', [PartnerReportController::class, 'methodStatus'])->whereNumber('method')->middleware('throttle:30,1')->name('partner.payment-methods.status');
});

Route::middleware(['auth', 'verified', EnsureSuperAdmin::class])->group(function () {
    $contentKeys = array_keys(config('site_content.pages', []));

    Route::get('/super-admin', [SuperAdminController::class, 'index'])->name('super-admin');
    Route::redirect('/admin', '/super-admin')->name('admin');

    // Account settings stay reachable while a one-time password is still in use.
    Route::patch('/super-admin/account', [AccountController::class, 'updateProfile'])->name('super-admin.account.update');
    Route::put('/super-admin/account/password', [AccountController::class, 'updatePassword'])
        ->middleware('throttle:6,1')
        ->name('super-admin.account.password');

    Route::prefix('super-admin')->name('super-admin.')->middleware(EnsurePasswordChanged::class)->group(function () use ($contentKeys) {
        Route::put('/content/{key}', [SuperAdminController::class, 'saveDraft'])->whereIn('key', $contentKeys)->name('content.draft');
        Route::post('/content/{key}/publish', [SuperAdminController::class, 'publish'])->whereIn('key', $contentKeys)->name('content.publish');
        Route::delete('/content/{key}/draft', [SuperAdminController::class, 'discardDraft'])->whereIn('key', $contentKeys)->name('content.discard');
        Route::get('/preview/{key}', [SuperAdminController::class, 'startPreview'])->whereIn('key', $contentKeys)->name('preview.start');
        Route::get('/preview-exit', [SuperAdminController::class, 'stopPreview'])->name('preview.stop');
        Route::get('/activity/export', [SuperAdminController::class, 'exportActivity'])->name('activity.export');
        Route::get('/orders', [AdminOrderController::class, 'index'])->name('orders.index');
        Route::get('/offers/export', [SuperAdminController::class, 'exportOffers'])->name('offers.export');
        Route::delete('/partner-businesses/{business}/uploads/{document}', [PartnerBusinessController::class, 'destroyForAdmin'])->whereNumber('document')->middleware('throttle:6,1')->name('partner-businesses.documents.destroy');
        Route::get('/partner-businesses/{business}/documents/{type}', [PartnerBusinessController::class, 'showForAdmin'])->name('partner-businesses.documents.show');
        Route::get('/partner-businesses/{business}/branches/{location}/licence', [PartnerBusinessController::class, 'showBranchLicenceForAdmin'])->whereNumber('location')->name('partner-businesses.branches.licence.show');
        Route::post('/partner-businesses/{business}/licences/{licence}/verify', [PartnerLicenceReviewController::class, 'verify'])->whereNumber('licence')->name('partner-businesses.licences.verify');
        Route::post('/partner-businesses/{business}/licences/{licence}/reject', [PartnerLicenceReviewController::class, 'reject'])->whereNumber('licence')->name('partner-businesses.licences.reject');
        Route::post('/partner-businesses/{business}/licence-hold/release', [PartnerLicenceReviewController::class, 'release'])->name('partner-businesses.licence-hold.release');

        Route::get('/offerings/{offering}/image', [OfferingReviewController::class, 'image'])->whereNumber('offering')->middleware('throttle:120,1')->name('offerings.image');
        Route::post('/offerings/{offering}/approve', [OfferingReviewController::class, 'approve'])->whereNumber('offering')->name('offerings.approve');
        Route::post('/offerings/{offering}/reject', [OfferingReviewController::class, 'reject'])->whereNumber('offering')->name('offerings.reject');

        // Sign a partner out of every device (lost phone, shared login, suspension).
        Route::delete('/partner-businesses/{partner}/sessions', [PartnerSessionController::class, 'destroyForPartner'])->whereNumber('partner')->name('partner-businesses.sessions.destroy');

        // The business types partners choose from when they register a business.
        Route::prefix('business-types')->name('business-types.')->controller(BusinessTypeController::class)->group(function () {
            Route::post('/', 'store')->name('store');
            Route::put('/{type}', 'update')->name('update');
            Route::post('/{type}/hide', 'hide')->name('hide');
            Route::post('/{type}/show', 'show')->name('show');
            Route::post('/{type}/move', 'move')->name('move');
            Route::delete('/{type}', 'destroy')->name('destroy');
        });

        Route::prefix('mobile')->name('mobile.')->controller(MobileAppController::class)->group(function () {
            Route::put('/versions', 'updateVersions')->name('versions');
            Route::put('/maintenance', 'updateMaintenance')->name('maintenance');
            Route::put('/support', 'updateSupport')->name('support');
            Route::post('/announcements', 'storeAnnouncement')->name('announcements.store');
            Route::put('/announcements/{announcement}', 'updateAnnouncement')->name('announcements.update');
            Route::delete('/announcements/{announcement}', 'destroyAnnouncement')->name('announcements.destroy');
            Route::post('/features', 'storeFeature')->name('features.store');
            Route::put('/features/{feature}', 'updateFeature')->name('features.update');
            Route::delete('/features/{feature}', 'destroyFeature')->name('features.destroy');
        });
    });
});
