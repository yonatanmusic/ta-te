const STRINGS = {
  en: {
    shopTitle: 'Tea Cup Atelier', guestImportLabel: 'Transfer this browser’s guest progress, Rhythm Points and cup collection into this new account. Only select this if the data belongs to you; leave it unchecked if someone else has used this device.', cupColors: 'Cup colours', cupAccessories: 'Cup accessories', noAccessory: 'No accessory', practiceRpEarned: '+{n} Rhythm Points for practising!', practiceRpTryAgain: 'Try again to earn Rhythm Points.', practiceRpCap: 'You have reached today’s practice reward limit. Come back tomorrow!', shopIntro: 'Spend Rhythm Points on optional teacup glazes. Your choice changes the cup’s colour in every guardian trial.', buy: 'Buy', equip: 'Equip', equipped: 'Equipped', itemEquipped: 'Your teacup glaze has changed.', itemPurchased: 'Glaze purchased! Equip it whenever you like.', notEnoughPoints: 'You need more Rhythm Points for that glaze.', shopError: 'The shop could not complete that action. Please try again.', defaultCup: 'Original glaze', guestShopNote: 'Guest purchases are saved in this browser. Create an account to keep your collection across devices.', account: 'Account', username: 'Username', email: 'Email', emailOptional: 'Email (optional)', usernameOrVerifiedEmail: 'Username or verified email', password: 'Password', showPassword: 'Show password', hidePassword: 'Hide password', signIn: 'Sign in', signOut: 'Sign out', createAccount: 'Create account', pleaseWait: 'Please wait…', accountSignedIn: 'You are signed in. Your progress is synced.', accountSignedOut: 'You have signed out.', accountOffline: 'Could not check your account. You can still play as a guest.', accountUsernameInvalid: 'Use 3–20 letters, numbers, underscores or hyphens for your username.', accountPasswordInvalid: 'Your password must be between 10 and 128 characters.', accountEmailInvalid: 'That email address does not look valid.', accountExists: 'That username or email is already in use.', accountCredentialsInvalid: 'The username or password is incorrect.', accountRateLimited: 'Too many failed attempts. Please wait 2 minutes before trying again.', accountRegistrationUnavailable: 'The account could not be created on the server. Your entries have been kept; please try again shortly.', accountRequestTooLarge: 'The submitted information is too long. Please shorten it and try again.', accountOriginBlocked: 'The request was blocked by the site security check. Refresh the page and try again.', accountRequestFailed: 'The request could not be completed. Your entries have been kept; please try again.', accountPasswordHelp: 'Use at least 10 characters. Keep your password private and do not reuse one you use elsewhere.', accountEmailLoginHelp: 'Email sign-in is available after email verification is configured.', accountEmailLimit: 'Verify an email address to use email sign-in and password recovery.', accountTermsBefore: 'I have read and agree to the ', accountTermsLink: 'Terms of Service', accountPrivacyBefore: 'I have read and acknowledge the ', accountPrivacyLink: 'Privacy Policy', accountGuardianConsent: 'I confirm that I am 18 or older, or, if I am under 18, my parent or legal guardian has given permission for me to use Ta-Te and has been asked to read both documents.', accountLegalAcceptanceRequired: 'Please accept the Terms, acknowledge the Privacy Policy and confirm the age or parental-permission statement before creating an account.',
    termsPrivacy: 'Terms of use & privacy', accountEmailSection: 'Email address', accountSaveEmail: 'Save email address', accountEmailAddedNoDelivery: 'Your email was saved, but the verification email could not be sent. Try again later.', accountChangePasswordByEmail: 'Change password by email', accountVerifyEmailForReset: 'Add and verify an email address before requesting a password reset.',
    accountVerificationPending: 'Your email address is not verified yet.', accountCheckSpam: 'If the message is missing, check Spam or Junk. Gmail may place the first message there.', openGmail: 'Open Gmail',
    accountVerifyEmail: 'Verify email address',
    accountVerifyPrompt: 'Select the button below to confirm that you can access this email address.',
    accountVerificationSent: 'A verification email has been sent. Check your inbox and Spam/Junk folder, then open the link to verify your address.',
    accountVerificationUnavailable: 'Your account was created, but email sending is not configured yet. You can still sign in with your username.',
    accountVerificationDeliveryFailed: 'Your account was created, but the verification email could not be sent. Try resending it from Account.',
    accountEmailVerified: 'Your email address is verified.',
    accountVerificationInvalid: 'That verification link is invalid or expired. Request another one.',
    accountResendVerification: 'Resend verification email',
    accountForgotPassword: 'Forgot password?',
    accountResetPassword: 'Reset password',
    accountResetRequest: 'Enter the verified email address linked to your account. We will send a reset link if it matches.',
    accountForgotPasswordEmailHelp: 'If you have not added an email yet, go back to sign in with your username and password. Then open Account → Email address, save your email, and verify it using the link we send. If you cannot sign in, password recovery cannot be completed without a previously verified email.',
    accountResetRequestSent: 'If a verified account uses that address, a password reset email has been sent.',
    accountResetComplete: 'Your password has been reset. Sign in with your new password.',
    accountResetInvalid: 'This reset link is invalid or expired. Request another one.',
    accountEmailServiceUnavailable: 'Email sending is not configured yet. Please try again later.',
    accountEmailRateLimited: 'Too many email requests. Please wait and try again.',
    accountEmailDeliveryFailed: 'The email could not be sent. Please try again later.',
    accountBackToSignIn: 'Back to sign in', usernameOnlyAccount: 'Username account', displayName: 'Display name', profileDetails: 'Profile details', saveChanges: 'Save changes', accountDisplayNameInvalid: 'Your display name must be 30 characters or fewer.', accountDisplayNameSaved: 'Your display name has been updated.', confirmPassword: 'Confirm your password', changeUsername: 'Change username', accountUsernameSaved: 'Your username has been updated.', accountUsernameTaken: 'That username is already in use.', teaCollection: 'Harvested teas', noTeaYet: 'No teas harvested yet. Complete a planet’s guardian trial to collect its tea.', achievements: 'Achievements', noAchievementsYet: 'Your first achievement is waiting among the stars.', rhythmPoints: 'Rhythm Points', teaHarvests: 'Teas harvested', starsTotal: 'Stars earned', train: 'Practice', empire: 'Your tea empire', territory: '{a} of {b} planets are yours', locked: 'locked', toMap: 'Star map', newTea: 'The planet is yours! New tea: {tea}', openAll: 'Teacher: open every planet', lockAll: 'Teacher: lock planets again',
    yourShip: 'Your teacup', battleTitle: 'Guardian trials', battleHint: 'Complete musical trials to earn permission to harvest each planet’s tea.', guardianName: 'Planetary guardian', blessing: 'Harvest permission', warmth: 'Tea temperature', guardianTrialTitle: 'The coffee sphinx’s musical riddle', guardianStory: 'This guardian protects the planet’s tea: {tea}. Show your rhythmic skill to earn permission to harvest it.', guardianPrompt: 'Choose your challenge and prepare to sing the rhythm.', guardianRiddle: 'A rhythm puzzle stands between you and this planet’s tea. Let us hear your solfège!', guardianIntro: 'This planet’s guardian watches over its tea. Complete the musical trial to earn the right to harvest it.', guardianFeedback: 'The guardian is listening carefully. Keep the cup warm!', guardianImpressed: 'Excellent rhythm! The guardian recognises your skill.', guardianBlessingSpeech: 'Your rhythm has earned you the right to harvest {tea} for your tea empire!', blessingEarned: 'Harvest permission granted!', rpEarned: '+{n} Rhythm Points', teaAlreadyHarvested: 'You already harvested {tea}. Replay to improve your stars.', newAchievements: 'Achievement unlocked: {names}', claimBlessing: 'Claim harvest rights', meetGuardian: 'Meet the guardian', backToGuardian: 'Back to the guardian', singNow: 'Sing the solfège', nextChallenge: 'Next riddle', cupFrozen: 'Your tea has frozen solid! Warm the cup before the next riddle.', cupThawed: 'The cup is warming again. The blessing you earned remains.', thawCup: 'Warm the teacup', cupWarm: 'Warm', cupCool: 'Cooling', cupFrozenShort: 'Frozen solid', accuracyLabel: 'Rhythm accuracy', readySay: 'Read the rhythm, then sing it in time.', readyTap: 'Read the rhythm, then tap along.', calTitle: 'Voice check', calHelp: 'Press the button, wait for the count, then say “ta” each time the dot lands.', calStart: 'Check my voice', calFail: 'I couldn’t hear enough. Say each ta clearly and close to the microphone.', calDone: 'Voice ready. The guardian awaits.', tapInstead: 'Practise by tapping', useVoice: 'Sing aloud', tapPracticeNote: 'Tapping is available as a practice alternative; singing is the intended challenge.', noMicTap: 'No microphone available, so you can tap the rhythm instead.', recalibrate: 'Check my voice again', tapHere: 'Tap here', listen: 'Listen', begin: 'Begin the riddle', nextStage: 'Next planet', newHere: 'Rhythms introduced on this planet. Tap a block to hear it.', playAgain: 'Try this planet again', won: 'Harvest rights earned!', lost: 'Try again', accuracy: 'Average accuracy {n}% over {turns} riddles', tooMany: '{n} extra sounds cooled your tea', bars: 'bars',
    appName: 'Ta-Te', tagline: 'Say the rhythm out loud.', meter: 'Time', bars: 'Bars', undo: 'Undo', chart: 'All the rhythms', chartHint: 'Tap a block to hear it.',
    compete: 'Team game', hostGame: 'Host a game', joinGame: 'Join a game',
    home: 'Home', theme: 'Light or dark', language: 'עברית',
    level: 'Level', speed: 'Speed', slow: 'Slow', medium: 'Medium', fast: 'Fast',
    listen: 'Listen', start: 'Start', stop: 'Stop', next: 'New rhythm', again: 'Try again',
    showWords: 'Show syllables', hideWords: 'Hide syllables',
    countIn: 'Get ready', go: 'Say it now', goTap: 'Tap now', listening: 'Listen',
    headphones: 'Find a quiet spot. Press Start, wait for the count-in, then say the rhythm in time with the dot.',
    noMic: 'The microphone is blocked. Allow it in your browser settings, or practise without it.',
    withoutMic: 'Practise without microphone', heardNothing: 'I didn’t hear anything. Try a little louder, closer to the phone.',
    stars3: 'Right on the beat', stars2: 'Nearly there', stars1: 'Keep going', stars0: 'Try that one again',
    good: 'on time', early: 'early', late: 'late', missed: 'missed',
    extra: 'Extra sounds: {n}', yourVoice: 'Hear yourself', tapHere: 'Tap here',
    pickOne: 'Which one did you hear?', right: 'That’s it. Now say it.', wrong: 'Not that one. The right one is marked.',
    check: 'Check', clear: 'Clear', buildAsk: 'Tap the blocks in the order you hear them.',
    teams: 'Teams', rounds: 'Rounds', roundTypes: 'What to play', create: 'Create game',
    code: 'Game code', yourName: 'Your name', join: 'Join', joinAt: 'Scan, or open this page and enter the code.',
    waiting: 'Waiting for players', startGame: 'Start the game', youAreIn: 'You’re in. Watch for the first round.',
    team0: 'Tomato', team1: 'Blueberry', team2: 'Lemon', team3: 'Mint',
    round: 'Round {a} of {b}', turnOf: 'Team {team}, your turn', sayTogether: 'Say it together. Your teacher gives the points.',
    watch: 'Listen to the other team', judge: 'How did they do?', j0: 'Not yet', j50: 'Getting there', j100: 'Good', j150: 'Perfect',
    playRhythm: 'Play the rhythm', listenHost: 'Listen to the host’s speaker.', reveal: 'Show the answer',
    nextRound: 'Next', answered: '{a} of {b} answered', sent: 'Answer sent', send: 'Send answer',
    points: 'points', winner: 'Team {team} wins', tie: 'It’s a tie', endGame: 'End game', newGame: 'New game',
    correct: 'Correct', incorrect: 'Not this time', leave: 'Leave game',
    noRoom: 'No game has that code. Check the code and try again.', offline: 'Reconnecting…',
    failed: 'Couldn’t reach the game server. Check your connection and try again.',
    needPlayers: 'At least one player needs to join first.',
    learn: 'Learn', mix: 'Mix', master: 'Master',
    tutTitle: 'How to play', tutNext: 'Next', tutBack: 'Back', tutSkip: 'Skip tutorial', tutDone: 'Let’s go!',
    tut1B: 'Welcome! Read the rhythm, then sing it in time with the beat.',
    tut2B: 'Choose a challenge and follow the on-screen instructions. You can listen to the rhythm before you begin.',
    tut3B: 'When asked, allow microphone access so Ta-Te can listen to your rhythm. You can use the tapping alternative if you cannot use a microphone.',
    tut4B: 'Your results and progress are saved as you play. Use the ? button whenever you want to see this guide again.',
  },
  he: {
    shopTitle: 'בית מלאכת הספלים', guestImportLabel: 'להעביר לחשבון החדש את ההתקדמות, נקודות הקצב ואוסף הספלים של האורח בדפדפן הזה. סמנו רק אם הנתונים שייכים לכם; השאירו ללא סימון אם אדם אחר השתמש במכשיר.', cupColors: 'צבעי הספל', cupAccessories: 'אביזרים לספל', noAccessory: 'ללא אביזר', practiceRpEarned: '+{n} נקודות קצב על התרגול!', practiceRpTryAgain: 'נסו שוב כדי לזכות בנקודות קצב.', practiceRpCap: 'הגעתם למכסת נקודות התרגול היומית. אפשר לחזור מחר!', shopIntro: 'השתמשו בנקודות קצב כדי לקנות זיגוגים לספל התה. הבחירה משנה את צבע הספל בכל מבחני השומרים.', buy: 'לקנות', equip: 'לצייד', equipped: 'בשימוש', itemEquipped: 'זיגוג הספל הוחלף.', itemPurchased: 'הזיגוג נקנה! אפשר לצייד אותו מתי שתרצו.', notEnoughPoints: 'אין מספיק נקודות קצב לזיגוג הזה.', shopError: 'החנות לא הצליחה לבצע את הפעולה. נסו שוב.', defaultCup: 'הזיגוג המקורי', guestShopNote: 'רכישות אורח נשמרות בדפדפן הזה. צרו חשבון כדי לשמור את האוסף בין מכשירים.', account: 'חשבון', username: 'שם משתמש', email: 'דוא״ל', emailOptional: 'דוא״ל (לא חובה)', usernameOrVerifiedEmail: 'שם משתמש או דוא״ל מאומת', password: 'סיסמה', showPassword: 'הצג סיסמה', hidePassword: 'הסתר סיסמה', signIn: 'כניסה', signOut: 'יציאה', createAccount: 'יצירת חשבון', pleaseWait: 'נא להמתין…', accountSignedIn: 'התחברתם. ההתקדמות מסונכרנת.', accountSignedOut: 'התנתקתם מהחשבון.', accountOffline: 'לא ניתן לבדוק את החשבון. אפשר להמשיך לשחק כאורחים.', accountUsernameInvalid: 'שם המשתמש צריך להכיל 3–20 אותיות באנגלית, ספרות, קווים תחתונים או מקפים.', accountPasswordInvalid: 'הסיסמה צריכה להכיל בין 10 ל־128 תווים.', accountEmailInvalid: 'כתובת הדוא״ל אינה תקינה.', accountExists: 'שם המשתמש או כתובת הדוא״ל כבר בשימוש.', accountCredentialsInvalid: 'שם המשתמש או הסיסמה אינם נכונים.', accountRateLimited: 'בוצעו יותר מדי ניסיונות כושלים. יש להמתין 2 דקות ולנסות שוב.', accountRegistrationUnavailable: 'לא ניתן ליצור את החשבון כרגע. הפרטים נשמרו בטופס; נסו שוב בעוד זמן קצר.', accountRequestTooLarge: 'הפרטים שנשלחו ארוכים מדי. קצרו אותם ונסו שוב.', accountOriginBlocked: 'בקשתכם נחסמה בבדיקת האבטחה. רעננו את הדף ונסו שוב.', accountRequestFailed: 'לא ניתן להשלים את הבקשה. הפרטים נשמרו בטופס; נסו שוב.', accountPasswordHelp: 'יש להשתמש בלפחות 10 תווים. שמרו את הסיסמה לעצמכם ואל תשתמשו בסיסמה ממקום אחר.', accountEmailLoginHelp: 'כניסה באמצעות דוא״ל תתאפשר לאחר הגדרת אימות דוא״ל.', accountEmailLimit: 'יש לאמת כתובת דוא״ל כדי להשתמש בכניסה באמצעות דוא״ל ובשחזור סיסמה.', accountTermsBefore: 'קראתי ואני מסכים/ה ל', accountTermsLink: 'תנאי השימוש', accountPrivacyBefore: 'קראתי ואני מאשר/ת שקראתי את ', accountPrivacyLink: 'מדיניות הפרטיות', accountGuardianConsent: 'אני מאשר/ת שמלאו לי 18 שנים, או שאם טרם מלאו לי 18, הורה או אפוטרופוס חוקי נתן לי רשות להשתמש בתא־תה והתבקש לקרוא את שני המסמכים.', accountLegalAcceptanceRequired: 'יש לאשר את תנאי השימוש, לאשר שקראתם את מדיניות הפרטיות ולאשר את הצהרת הגיל או הסכמת ההורה לפני יצירת החשבון.',
    termsPrivacy: 'תנאי שימוש ופרטיות', accountEmailSection: 'כתובת דוא״ל', accountSaveEmail: 'שמירת כתובת הדוא״ל', accountEmailAddedNoDelivery: 'כתובת הדוא״ל נשמרה, אך לא ניתן היה לשלוח את הודעת האימות. נסו שוב מאוחר יותר.', accountChangePasswordByEmail: 'שינוי סיסמה באמצעות דוא״ל', accountVerifyEmailForReset: 'יש להוסיף ולאמת כתובת דוא״ל לפני בקשת איפוס סיסמה.',
    accountVerificationPending: 'כתובת הדוא״ל עדיין לא אומתה.', accountCheckSpam: 'אם ההודעה לא מופיעה, בדקו גם בתיקיית הספאם או דואר הזבל. Gmail עשוי להעביר לשם את ההודעה הראשונה.', openGmail: 'פתיחת Gmail',
    accountVerifyEmail: 'אימות כתובת דוא״ל',
    accountVerifyPrompt: 'לחצו על הכפתור כדי לאשר שיש לכם גישה לכתובת הדוא״ל הזו.',
    accountVerificationSent: 'נשלח מייל אימות. בדקו גם בתיקיית הספאם או דואר הזבל ופתחו את הקישור כדי לאמת את הכתובת.',
    accountVerificationUnavailable: 'החשבון נוצר, אך שליחת דוא״ל עדיין אינה מוגדרת. אפשר להתחבר באמצעות שם המשתמש.',
    accountVerificationDeliveryFailed: 'החשבון נוצר, אך לא ניתן היה לשלוח את מייל האימות. אפשר לנסות לשלוח אותו שוב דרך החשבון.',
    accountEmailVerified: 'כתובת הדוא״ל אומתה.',
    accountVerificationInvalid: 'קישור האימות אינו תקין או שפג תוקפו. בקשו קישור חדש.',
    accountResendVerification: 'שליחת מייל אימות מחדש',
    accountForgotPassword: 'שכחתם סיסמה?',
    accountResetPassword: 'איפוס סיסמה',
    accountResetRequest: 'הזינו את כתובת הדוא״ל המאומתת שמקושרת לחשבון. נשלח קישור איפוס אם היא מתאימה.',
    accountForgotPasswordEmailHelp: 'אם עדיין לא הוספתם כתובת דוא״ל, חזרו למסך הכניסה והתחברו באמצעות שם המשתמש והסיסמה. לאחר מכן פתחו את החשבון ← כתובת דוא״ל, שמרו את הכתובת ואמתו אותה דרך הקישור שנשלח אליכם. אם אינכם מצליחים להתחבר, לא ניתן לשחזר את הסיסמה ללא כתובת שאומתה מראש.',
    accountResetRequestSent: 'אם קיימת כתובת מאומתת כזו בחשבון, נשלח אליה מייל לאיפוס הסיסמה.',
    accountResetComplete: 'הסיסמה אופסה. התחברו באמצעות הסיסמה החדשה.',
    accountResetInvalid: 'קישור האיפוס אינו תקין או שפג תוקפו. בקשו קישור חדש.',
    accountEmailServiceUnavailable: 'שליחת דוא״ל עדיין אינה מוגדרת. נסו שוב מאוחר יותר.',
    accountEmailRateLimited: 'נשלחו יותר מדי בקשות דוא״ל. המתינו ונסו שוב.',
    accountEmailDeliveryFailed: 'לא ניתן היה לשלוח את המייל. נסו שוב מאוחר יותר.',
    accountBackToSignIn: 'חזרה לכניסה', usernameOnlyAccount: 'חשבון שם משתמש', displayName: 'שם תצוגה', profileDetails: 'פרטי פרופיל', saveChanges: 'שמירת שינויים', accountDisplayNameInvalid: 'שם התצוגה יכול להכיל עד 30 תווים.', accountDisplayNameSaved: 'שם התצוגה עודכן.', confirmPassword: 'אישור הסיסמה', changeUsername: 'שינוי שם משתמש', accountUsernameSaved: 'שם המשתמש עודכן.', accountUsernameTaken: 'שם המשתמש הזה כבר בשימוש.', teaCollection: 'התה שנקטף', noTeaYet: 'עדיין לא נקטף תה. השלימו את מבחן השומר בכוכב כדי לאסוף את התה שלו.', achievements: 'הישגים', noAchievementsYet: 'ההישג הראשון שלכם מחכה בין הכוכבים.', rhythmPoints: 'נקודות קצב', teaHarvests: 'סוגי תה שנקטפו', starsTotal: 'כוכבים שהושגו', train: 'אימון', empire: 'אימפריית התה שלכם', territory: '{a} מתוך {b} כוכבים בידיכם', locked: 'נעול', toMap: 'מפת הכוכבים', newTea: 'הכוכב שלכם! תה חדש: {tea}', openAll: 'למורה: לפתוח את כל הכוכבים', lockAll: 'למורה: לנעול שוב את הכוכבים',
    yourShip: 'ספל התה שלך', battleTitle: 'מבחני השומרים', battleHint: 'משלימים מבחנים מוזיקליים כדי לקבל רשות לקטוף את התה בכל כוכב.', guardianName: 'שומר הכוכב', blessing: 'רשות לקטוף תה', warmth: 'טמפרטורת התה', guardianTrialTitle: 'חידת הקצב של ספינקס הקפה', guardianStory: 'השומר מגן על התה בכוכב הזה: {tea}. הוכיחו את המיומנות הקצבית שלכם וזכו ברשות לקטוף אותו.', guardianPrompt: 'בחרו רמת אתגר והתכוננו לשיר את המקצב.', guardianRiddle: 'חידת קצב מפרידה ביניכם לבין התה בכוכב הזה. הבה נשמע את הסולפז׳ שלכם!', guardianIntro: 'השומר מגן על התה בכוכב הזה. השלימו את המבחן המוזיקלי כדי לזכות בזכות לקטוף אותו.', guardianFeedback: 'השומר מקשיב בתשומת לב. שמרו על הספל חם!', guardianImpressed: 'מקצב מצוין! השומר מכיר במיומנות שלכם.', guardianBlessingSpeech: 'המקצב שלכם העניק לכם את הזכות לקטוף את {tea} לאימפריית התה!', blessingEarned: 'קיבלתם רשות לקטוף תה!', rpEarned: '+{n} נקודות קצב', teaAlreadyHarvested: 'כבר קטפתם את {tea}. אפשר לשחק שוב כדי לשפר את מספר הכוכבים.', newAchievements: 'הישג חדש: {names}', claimBlessing: 'לקבל את זכות הקטיף', meetGuardian: 'לפגוש את השומר', backToGuardian: 'חזרה לשומר', singNow: 'לשיר את הסולפז׳', nextChallenge: 'החידה הבאה', cupFrozen: 'התה קפא לגמרי! חממו את הספל לפני החידה הבאה.', cupThawed: 'הספל מתחמם שוב. הברכה שכבר הרווחתם נשמרת.', thawCup: 'לחמם את ספל התה', cupWarm: 'חם', cupCool: 'מתקרר', cupFrozenShort: 'קפוא לגמרי', accuracyLabel: 'דיוק קצבי', readySay: 'קראו את המקצב ואז שירו אותו בקצב.', readyTap: 'קראו את המקצב ואז הקישו יחד איתו.', calTitle: 'בדיקת קול', calHelp: 'לחצו על הכפתור, חכו לספירה, ואמרו ”תָאָ“ בכל פעם שהנקודה נוחתת.', calStart: 'לבדוק את הקול', calFail: 'לא שמעתי מספיק. אמרו כל ”תָאָ“ בבירור וקרוב למיקרופון.', calDone: 'הקול מוכן. השומר מחכה לכם.', tapInstead: 'לתרגל בהקשה', useVoice: 'לשיר בקול', tapPracticeNote: 'אפשר להקיש במקום לשיר לצורך תרגול; האתגר מיועד לשירה.', noMicTap: 'אין מיקרופון זמין, לכן אפשר להקיש את המקצב.', recalibrate: 'לבדוק את הקול שוב', tapHere: 'מקישים כאן', listen: 'להקשיב', begin: 'להתחיל את החידה', nextStage: 'לכוכב הבא', newHere: 'המקצבים שמופיעים בכוכב הזה. הקישו על קובייה כדי לשמוע.', playAgain: 'לנסות שוב בכוכב הזה', won: 'זכות הקטיף הושגה!', lost: 'נסו שוב', accuracy: 'דיוק ממוצע {n}% לאורך {turns} חידות', tooMany: '{n} צלילים מיותרים קיררו את התה', bars: 'תיבות',
    appName: 'תא־תה', tagline: 'אומרים את המקצב בקול.', meter: 'משקל', bars: 'תיבות', undo: 'ביטול', chart: 'כל המקצבים', chartHint: 'הקישו על קובייה כדי לשמוע אותה.',
    compete: 'משחק קבוצתי', hostGame: 'פתיחת משחק', joinGame: 'הצטרפות למשחק',
    home: 'בית', theme: 'בהיר או כהה', language: 'English',
    level: 'שלב', speed: 'מהירות', slow: 'לאט', medium: 'בינוני', fast: 'מהר',
    listen: 'להקשיב', start: 'להתחיל', stop: 'לעצור', next: 'מקצב חדש', again: 'לנסות שוב',
    showWords: 'להציג הברות', hideWords: 'להסתיר הברות',
    countIn: 'להתכונן', go: 'עכשיו אומרים', goTap: 'עכשיו מקישים', listening: 'מקשיבים',
    headphones: 'מצאו מקום שקט. לחצו על "להתחיל", חכו לספירה, ואז אמרו את המקצב יחד עם הנקודה.',
    noMic: 'המיקרופון חסום. אפשרו אותו בהגדרות הדפדפן, או תרגלו בלעדיו.',
    withoutMic: 'תרגול בלי מיקרופון', heardNothing: 'לא שמעתי כלום. נסו קצת יותר חזק וקרוב לטלפון.',
    stars3: 'בדיוק בקצב', stars2: 'כמעט', stars1: 'להמשיך לנסות', stars0: 'בואו ננסה שוב',
    good: 'בזמן', early: 'מוקדם', late: 'מאוחר', missed: 'חסר',
    extra: 'צלילים מיותרים: {n}', yourVoice: 'לשמוע את עצמי', tapHere: 'מקישים כאן',
    pickOne: 'איזה מקצב שמעתם?', right: 'נכון! עכשיו אומרים אותו.', wrong: 'לא זה. התשובה הנכונה מסומנת.',
    check: 'לבדוק', clear: 'למחוק', buildAsk: 'הקישו על הקוביות לפי הסדר ששמעתם.',
    teams: 'קבוצות', rounds: 'סיבובים', roundTypes: 'במה משחקים', create: 'ליצור משחק',
    code: 'קוד משחק', yourName: 'השם שלך', join: 'להצטרף', joinAt: 'סרקו, או פתחו את האתר והקלידו את הקוד.',
    waiting: 'מחכים לשחקנים', startGame: 'להתחיל את המשחק', youAreIn: 'אתם בפנים. חכו לסיבוב הראשון.',
    team0: 'עגבנייה', team1: 'אוכמנייה', team2: 'לימון', team3: 'נענע',
    round: 'סיבוב {a} מתוך {b}', turnOf: 'קבוצת {team}, תורכם', sayTogether: 'אמרו יחד. המורה נותן את הנקודות.',
    watch: 'הקשיבו לקבוצה השנייה', judge: 'איך הלך להם?', j0: 'עוד לא', j50: 'בדרך', j100: 'טוב', j150: 'מושלם',
    playRhythm: 'להשמיע את המקצב', listenHost: 'הקשיבו לרמקול של המנחה.', reveal: 'להציג את התשובה',
    nextRound: 'הבא', answered: '{a} מתוך {b} ענו', sent: 'התשובה נשלחה', send: 'לשלוח תשובה',
    points: 'נקודות', winner: 'קבוצת {team} ניצחה', tie: 'תיקו', endGame: 'לסיים משחק', newGame: 'משחק חדש',
    correct: 'נכון', incorrect: 'לא הפעם', leave: 'לצאת מהמשחק',
    noRoom: 'אין משחק עם הקוד הזה. בדקו את הקוד ונסו שוב.', offline: 'מתחברים מחדש…',
    failed: 'אין חיבור לשרת המשחק. בדקו את האינטרנט ונסו שוב.',
    needPlayers: 'לפחות שחקן אחד צריך להצטרף.',
    learn: 'למד', mix: 'ערב', master: 'מאסטר',
    tutTitle: 'איך משחקים', tutNext: 'הבא', tutBack: 'חזרה', tutSkip: 'דילוג על ההדרכה', tutDone: 'קדימה!',
    tut1B: 'ברוכים הבאים! קראו את המקצב ואז שירו אותו בהתאם לפעמה.',
    tut2B: 'בחרו אתגר ופעלו לפי ההוראות שעל המסך. אפשר להאזין למקצב לפני שמתחילים.',
    tut3B: 'כשתתבקשו, אפשרו גישה למיקרופון כדי שתא־תה יוכל להאזין למקצב. אפשר לבחור בהקשה אם אין אפשרות להשתמש במיקרופון.',
    tut4B: 'התוצאות וההתקדמות נשמרות בזמן המשחק. אפשר ללחוץ על ? בכל רגע כדי לפתוח שוב את ההדרכה.',
  },
};

const PROFILE_KEYS = new Set([
  'rp', 'unlockedStage', 'cupSkin', 'cupAccessory', 'ownedItems', 'achievements',
  'practiceRewardDate', 'practiceRewardPoints',
  'name', 'level', 'meter', 'bars', 'bpm', 'lag', 'tutorial', 'openAll',
  ...Array.from({ length: 30 }, (_, i) => `won${i + 1}`),
  ...Array.from({ length: 30 }, (_, i) => `tea${i + 1}`),
]);
let profileScope = 'guest';
const SYNCABLE_PROFILE_KEYS = new Set(['name', 'level', 'meter', 'bars', 'bpm', 'lag', 'tutorial', 'openAll']);
const scopedKey = (key) => PROFILE_KEYS.has(key) ? `ta-te:${profileScope}:${key}` : key;
export const store = {
  get(key) { try { return localStorage.getItem(scopedKey(key)); } catch { return null; } },
  set(key, value) {
    try { localStorage.setItem(scopedKey(key), value); } catch { /* private mode */ }
    if (SYNCABLE_PROFILE_KEYS.has(key) && /^account:[a-z0-9-]+$/i.test(profileScope) && typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ta-te:profile-setting', { detail: { key, value: String(value), scope: profileScope } }));
    }
  },
  setProfileScope(scope) {
    const next = scope === 'guest' || /^account:[a-z0-9-]+$/i.test(scope) ? scope : 'guest';
    const previous = profileScope;
    profileScope = next;
    if (previous !== next && typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ta-te:profile-scope-changed', { detail: { scope: next } }));
    }
  },
  getProfileScope() { return profileScope; },
  clearProfileScope(scope = profileScope) {
    try { for (const key of PROFILE_KEYS) localStorage.removeItem(`ta-te:${scope}:${key}`); } catch { /* private mode */ }
  },
  migrateLegacyProfile(scope) {
    try {
      const marker = 'ta-te:profile-storage-migrated:v1';
      if (localStorage.getItem(marker) === '1') return;
      for (const key of PROFILE_KEYS) {
        const legacy = localStorage.getItem(key);
        if (legacy !== null) localStorage.setItem(`ta-te:${scope}:${key}`, legacy);
        localStorage.removeItem(key);
      }
      localStorage.setItem(marker, '1');
    } catch { /* private mode */ }
  },
};

export let lang = store.get('lang') || 'he';
export function setLang(next) { lang = next; store.set('lang', next); }
export function t(key, vars = {}) {
  return Object.entries(vars).reduce((s, [k, v]) => s.replace(`{${k}}`, v), STRINGS[lang][key] ?? key);
}
