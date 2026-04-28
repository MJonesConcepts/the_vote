import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import process from "node:process";

const prisma = new PrismaClient();

async function main() {
  console.log("👤 Creating test users...");

  const [
    pwTanya, pwDanny, pwTasha, pwCarrie, pwAmel,
    pwEric, pwFatima, pwMarko, pwGhada, pwLeah,
    pwCasey, pwJeff, pwKufee, pwGuiermo, pwNosi,
  ] = await Promise.all([
    bcrypt.hash("Tanya1234", 12),
    bcrypt.hash("Danny1234", 12),
    bcrypt.hash("Tasha1234", 12),
    bcrypt.hash("Carrie1234", 12),
    bcrypt.hash("Amel1234", 12),
    bcrypt.hash("Eric1234", 12),
    bcrypt.hash("Fatima1234", 12),
    bcrypt.hash("Marko1234", 12),
    bcrypt.hash("Ghada1234", 12),
    bcrypt.hash("Leah1234", 12),
    bcrypt.hash("Casey1234", 12),
    bcrypt.hash("Jeff1234", 12),
    bcrypt.hash("Kufee1234", 12),
    bcrypt.hash("Guiermo1234", 12),
    bcrypt.hash("Nosindiso1234", 12),
  ]);

  const testUsers = [
    { email: "tanyajeffries@thevote.app", username: "tanya_j",    displayName: "Tanya Jeffries",    password: pwTanya,   bio: "Local politics watcher. Keeping city hall accountable.",          avatar: "/users/Tanya_Jeffries.png" },
    { email: "dannysoto@thevote.app",     username: "dsoto",       displayName: "Danny Soto",         password: pwDanny,   bio: "Tech enthusiast. Watching automation reshape the world.",         avatar: "/users/Danny_Soto.png" },
    { email: "tashasanders@thevote.app",  username: "tasha_s",     displayName: "Tasha Sanders",      password: pwTasha,   bio: "Community organizer and grassroots advocate.",                    avatar: "/users/Tasha_Sanders.png" },
    { email: "carriemac@thevote.app",     username: "carriemac",   displayName: "Carrie McTavish",    password: pwCarrie,  bio: "Journalist. Telling the stories that matter.",                    avatar: "/users/Carrie_McTavish.png" },
    { email: "amelfisher@thevote.app",    username: "amel_f",      displayName: "Amel Fisher",        password: pwAmel,    bio: "Traveler, cultural observer, lover of good debate.",              avatar: "/users/Amel_Fisher.png" },
    { email: "ericross@thevote.app",      username: "ericr",       displayName: "Eric Ross",          password: pwEric,    bio: "Film critic and pop culture commentator.",                        avatar: "/users/Eric_Ross.png" },
    { email: "fatimaaladamah@thevote.app",username: "fatima_a",    displayName: "Fatima Al Adamah",   password: pwFatima,  bio: "Human rights advocate and policy researcher.",                    avatar: "/users/Fatima_Aladamah.png" },
    { email: "markosenna@thevote.app",    username: "markosenna",  displayName: "Marko Senna",        password: pwMarko,   bio: "Entrepreneur and economic justice advocate.",                     avatar: "/users/anonymous.png" },
    { email: "ghadaali@thevote.app",      username: "ghada_a",     displayName: "Ghada Ali",          password: pwGhada,   bio: "Political analyst and social commentator.",                       avatar: "/users/Ghada_Ali.png" },
    { email: "leahjames@thevote.app",     username: "leahjames",   displayName: "Leah James",         password: pwLeah,    bio: "Environmental activist. The planet votes too.",                   avatar: "/users/Leah_James.png" },
    { email: "caseylindo@thevote.app",    username: "casey_l",     displayName: "Casey Lindo",        password: pwCasey,   bio: "Public health professional and community voice.",                 avatar: "/users/Casey_Lindo.png" },
    { email: "jeffcardiff@thevote.app",   username: "jeffcardiff", displayName: "Jeff Cardiff",       password: pwJeff,    bio: "Small business owner. Real talk about real issues.",              avatar: "/users/Jeff_Cardiff.png" },
    { email: "kufeeiyanda@thevote.app",   username: "kufee_i",     displayName: "Kufee Iyanda",       password: pwKufee,   bio: "Cultural educator and youth mentor.",                             avatar: "/users/Kufee_Iyanda.png" },
    { email: "guiermogonzoles@thevote.app",username: "guiermo_g",  displayName: "Guiermo Gonzales",   password: pwGuiermo, bio: "Immigration advocate and community liaison.",                     avatar: "/users/Guiermo_Gonzoles.png" },
    { email: "nosijibela@thevote.app",    username: "nosi_j",      displayName: "Nosi Jibela",        password: pwNosi,    bio: "Social entrepreneur building bridges across communities.",         avatar: "/users/anonymous.png" },
  ];

  let created = 0;
  for (const u of testUsers) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        username: u.username,
        displayName: u.displayName,
        password: u.password,
        bio: u.bio,
        avatar: u.avatar,
        isVerified: true,
        emailVerified: true,
      },
    });
    created++;
    console.log(`  ✅ ${u.displayName} (${u.username})`);
  }

  console.log(`\n🎉 ${created} test users created.`);
}

main()
  .catch((e) => {
    console.error("Error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
