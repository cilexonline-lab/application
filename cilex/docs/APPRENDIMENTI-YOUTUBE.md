# Apprendimenti da YouTube (27/11/2026)

Fonte: trascrizioni lette con TubeAlfred. Copertura: Mobbin (onboarding) e Code with Beto (Expo Router iOS 26) per intero; Software Mansion (Reanimated 4.2) quasi tutto; Brian Ortega (screen transitions) e uxpeak (psicologia UX) circa metà. Gli altri titoli trovati NON sono stati letti.

## Animazioni
- **Transizione condivisa di Reanimated (4.2+)**: sperimentale, dietro flag nel `package.json`, solo con `react-native-screens` (non sul web), tocca le layout animations. Non usarla in produzione. Per carta→dettaglio usare un'animazione normale (la carta si espande nel foglio).
- **Expo Router iOS 26 (SDK 55+)**: fogli (`formSheet`), tab native e transizioni zoom Apple sono nativi, solo iOS. Valutare solo se si cambia la navigazione e si rifà la build; oggi il foglio con Reanimated funziona anche su web e Android.
- **react-native-screen-transitions**: animazioni identiche su iOS e Android, ma è una libreria in più (regola: nessuna libreria nuova senza ok di Alex).

## Conversione e UX
- **Valori predefiniti**: il 70–90% degli utenti non cambia i default. Nel modulo Richiesta proporre persone/data già compilate e un pulsante con l'azione chiara.
- **Mai partire da zero** (goal gradient): barra di avanzamento già al 20% fa completare di più (Piano viaggio, modulo).
- **Valore prima della richiesta** (reciprocità): mostrare locali e servizi prima di chiedere un contatto, come già fa l'app.
- **Notifiche**: schermata che spiega a cosa servono prima del permesso di sistema alza molto le accettazioni (per il punto 13, solo progettazione).
- **Onboarding**: vendere il risultato, non le funzioni; non serve accorciare a tutti i costi, serve arrivare presto al "momento giusto". Dati dei video, da verificare prima di citarli come nostri.

## Proposta di ordine
1. Valori predefiniti + avanzamento nel modulo Richiesta. 2. Carte a catena e transizioni Standard (rapida, azzurro) / Luxury (lenta, oro). 3. Valutare il nativo iOS solo dopo la prova su iPhone vero.
