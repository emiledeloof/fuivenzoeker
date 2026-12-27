import { Section } from "./section";

/** Change privacy-en.tsx along with this text. */
export function PrivacyNl() {
  return (
    <>
      <h1>Privacy</h1>
      <p>Hier lees je wat Fuivenzoeker over je bewaart, wie dat kan zien en hoe je het weer weghaalt.</p>

      <Section title="Wie is verantwoordelijk?">
        {/* TODO before launch: fill in the operator's name and contact address. */}
        <p>
          <mark>[IN TE VULLEN: naam van de beheerder]</mark>, bereikbaar via <mark>[IN TE VULLEN: contactadres]</mark>.
        </p>
      </Section>

      <Section title="Wat we bewaren">
        <ul>
          <li>Je account: naam, gebruikersnaam, e-mailadres, taal en of je profiel openbaar is.</li>
          <li>Je wachtwoord, enkel als hash. Niemand kan het daaruit aflezen.</li>
          <li>
            Je profielfoto, als je er een kiest. We verkleinen ze en halen verborgen gegevens zoals de plaats en het
            toestel eruit.
          </li>
          <li>Per keer dat je je aanmeldt: het tijdstip, je IP-adres en welke browser je gebruikt.</li>
          <li>Je vrienden, vriendschapsverzoeken en wie je blokkeert.</li>
          <li>Welke fuiven je leuk vindt, waar je naartoe gaat en welke uitnodigingen je stuurt of krijgt.</li>
          <li>Welke organisaties je volgt.</li>
          <li>Je tickets, ook die je teruggeeft of doorgeeft, en wanneer en door wie ze gescand zijn.</li>
          <li>Voor welke tickets je op de wachtlijst staat en sinds wanneer.</li>
          <li>
            Van welke organisaties je lid bent, met je rol, en openstaande uitnodigingen daarvoor die je kreeg of
            verstuurde.
          </li>
          <li>
            Welke organisaties je maakte en, tot een moderator beslist, wat je invulde om te laten nagaan wie jullie
            zijn.
          </li>
          <li>Je berichten in de app, en meldingen die je over iets of iemand doet.</li>
          <li>
            Welke berichten je als organisator stuurt naar wie naar een fuif gaat, en of een moderator ze tegenhield.
          </li>
          <li>Welke tekst in je naam of gebruikersnaam op onze woordenlijst staat, als dat zo is.</li>
          <li>Mails aan jou die nog moeten vertrekken.</li>
          <li>Of een moderator je account blokkeerde en wanneer. Ben je zelf moderator, dan ook wat je beslist.</li>
        </ul>
        <p>We gebruiken dit om de site te laten werken en misbruik tegen te gaan. We verkopen niets door.</p>
      </Section>

      <Section title="Wie ziet wat?">
        <ul>
          <li>
            Je profiel is privé tot je het zelf openbaar zet. Anderen zien dan enkel je gebruikersnaam. Je vrienden zien
            ook je naam en foto.
          </li>
          <li>
            Zet je je profiel openbaar, dan kan iedereen je naam en foto zien. Wie het webadres van je foto kent, kan ze
            altijd openen, ook als je profiel privé is.
          </li>
          <li>Enkel je vrienden zien naar welke fuiven je gaat. Anderen zien alleen aantallen.</li>
          <li>
            Niemand ziet welke organisaties je volgt, ook de organisatie niet. Iedereen ziet enkel het aantal volgers.
          </li>
          <li>
            Neem je een ticket, dan zien de beheerders van de organisatie op de gastenlijst je naam, gebruikersnaam,
            soort ticket en wanneer je het nam en gescand werd, ook als je profiel privé is. Ze kunnen die lijst
            downloaden. Redacteurs en scanners krijgen de lijst niet, maar kunnen aan de deur wel een gast op naam
            opzoeken.
          </li>
          <li>
            Wie aan de deur scant, krijgt ook een lijst van de geldige tickets op de telefoon, om zonder verbinding
            verder te kunnen. Daarin staan het soort ticket, of het gescand is en een hash van de code, maar geen namen.
            De lijst verdwijnt als de scanpagina dichtgaat of de fuif voorbij is. Check-ins die nog niet verstuurd zijn,
            blijven zonder je naam op die telefoon tot dat gelukt is.
          </li>
          <li>
            Geef je een ticket door aan een vriend, dan krijgt die een melding en een mail met je naam. Op de
            gastenlijst staat vanaf dan enkel je vriend.
          </li>
          <li>
            Sta je op een wachtlijst, dan zie enkel jij je plaats. De organisatie ziet alleen hoeveel mensen er wachten,
            tot je een ticket krijgt.
          </li>
          <li>
            Ben je lid van een organisatie, dan zien de beheerders je gebruikersnaam en je rol. Nodigen ze je uit, dan
            zien ze het e-mailadres dat ze daarvoor invulden.
          </li>
          <li>
            Maak je een organisatie, dan zien moderatoren je naam, gebruikersnaam, e-mailadres en sinds wanneer je een
            account hebt, tot ze de organisatie goedkeuren of weigeren. Wat je voor hen invulde, zien ook de andere
            beheerders van de organisatie.
          </li>
          <li>
            Stuurt een organisatie een bericht naar iedereen die naar een fuif gaat, dan ziet ze enkel hoeveel mensen
            het krijgen, niet wie. Stuur je zelf zo&apos;n bericht, dan staat de naam van de organisatie erbij. Wordt de
            fuif gemeld, dan zien moderatoren het bericht en je gebruikersnaam.
          </li>
          <li>
            We vergelijken namen en teksten automatisch met een woordenlijst met onder andere scheldwoorden en
            bedreigingen: je naam en gebruikersnaam, en wat je over een organisatie of een fuif schrijft. Staat er iets
            van op de lijst, dan ziet een moderator dat. Een bericht aan bezoekers wacht dan tot een moderator het
            nakijkt, en die ziet ook je gebruikersnaam. Er beslist altijd een mens, nooit de computer.
          </li>
          <li>Moderatoren lezen meldingen en zien wie ze stuurde.</li>
          <li>
            Blokkeert een moderator je account, dan ziet niemand je profiel nog. Een organisatie ziet je wel nog op de
            gastenlijst als je een ticket hebt.
          </li>
          <li>Wie de site technisch beheert, kan bij de databank en de bestanden.</li>
        </ul>
      </Section>

      <Section title="Cookies">
        <p>
          We gebruiken enkel een cookie om je aangemeld te houden en een om de taal te onthouden die je kiest. Er zijn
          geen trackers, advertenties of statistieken van derden.
        </p>
      </Section>

      <Section title="Hoelang?">
        <p>
          We bewaren je gegevens zolang je account bestaat, met enkele uitzonderingen. Een account waarvan het
          e-mailadres na 7 dagen niet bevestigd is, wissen we. Berichten in de app wissen we na een jaar, en
          aanmeldingen en uitnodigingen voor een organisatie binnen een dag nadat ze verlopen. Een mail wissen we zodra
          hij vertrokken is, of na een dag als dat niet lukt. Verwijder je je account, dan wissen we je profiel, foto,
          vrienden, tickets, plaatsen op wachtlijsten en aanmeldingen meteen. Was je ticket al gescand, dan blijft je
          plaats bezet, zonder je naam. Een melding die je deed, blijft bestaan zonder je naam, net als wat je als
          moderator besliste. Een bericht dat je als organisator stuurde, blijft ook bestaan zonder je naam, tot de fuif
          of de organisatie verwijderd wordt. Blokkeert een moderator je account, dan blijven je gegevens bewaard, zodat
          je met hetzelfde adres geen nieuw account kan maken. Wil je ze laten wissen, gebruik dan het contactadres
          hierboven. Een organisatie die je maakte en die nog een andere beheerder heeft, blijft ook bestaan, zonder
          link met jou. Wacht ze nog op goedkeuring, dan blijft ook de tekst voor de moderator staan. Die tekst wissen
          we zodra een moderator de organisatie goedkeurt. Weigert een moderator ze, dan wissen we de hele organisatie
          meteen. Een gastenlijst die een organisatie al downloadde, kunnen wij niet wissen. In back-ups kunnen gegevens
          nog een tijd blijven staan: <mark>[IN TE VULLEN: hoelang back-ups bewaard worden]</mark>.
        </p>
      </Section>

      <Section title="Jonger dan 18?">
        <p>
          Daarom staat elk profiel standaard op privé. In België kan je vanaf 13 jaar zelf toestemming geven voor het
          gebruik van je gegevens op een site als deze. Ben je jonger, vraag dan eerst een ouder of voogd om
          toestemming.
        </p>
      </Section>

      <Section title="Jouw rechten">
        <p>
          Bij je instellingen kan je je gegevens aanpassen, downloaden en je account verwijderen. In de download staan
          geen meldingen van anderen over jou en ook niet wie jou blokkeert, om hen te beschermen. Heb je daar een vraag
          over, wil je bezwaar maken of lukt iets niet, gebruik dan het contactadres hierboven. Je kan ook een klacht
          indienen bij de{" "}
          <a className="link" href="https://www.gegevensbeschermingsautoriteit.be">
            Gegevensbeschermingsautoriteit
          </a>
          .
        </p>
      </Section>
    </>
  );
}
