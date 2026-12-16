# Phase 228 — Datos de prod para El método (solo lectura, 2026-12-15)

Sacados de la base `eltemplo` de producción con una sesión de solo lectura. Precondición del plan 228-25 (migración 0393). Separador de columnas: tabulador.

## Rutas (`routes`)

`display_name` vacío = la ruta no tiene nombre (hay que proponerlo). `fuera_del_arbol` = 1 son las 7 que no entran en el árbol de fuerza.

```tsv
id	code	display_name	fuera_del_arbol
1	BL	Back Lever	0
2	DS	Dragon Squat	0
3	FL	Front Lever	0
4	FLR	Front Lever Row	0
5	HD/ID	Fondos	0
8	HSPU	Handstand Push Up	0
9	HT		0
10	L	Lunge	0
11	MN/RP	Manna	0
12	MU	Muscle Up	0
13	NC		0
14	OAP	One Arm Pull Up	0
15	OAPU	One Arm Push Up	0
16	OAR	One Arm Row	0
17	PHS	Press Handstand	0
18	PL	Planche	0
19	PLPU	Planche Push Up	0
20	PS	Pistol Squat	0
21	QC		0
30	REVERSE HYPER	Reverse Hyper	0
29	SIDE PCK	Side Pancake	0
22	SS	Sissy Squat	0
23	SU	Step Up	0
24	TTB	Toes To Bar	0
28	AF	Animal Flow	1
26	BRIDGE	Bridge	1
31	FB	Full Body	1
6	HR	Espinales y planchas laterales	1
7	HS	Handstand	1
27	PIKE	Pike	1
25	SPAGAT	Spagat	1
```

## Ejercicios por ruta (`exercises.route`): cantidad y hasta 8 ejemplos

Sirve para escribir la línea de «qué trabaja» de cada ruta. Un código que aparece acá y no en `routes` no es una ruta publicada.

```tsv
route	ejercicios	ejemplos
	98	1/2 BURPEE ; 1/2 BURPEE CARPA ; AROUND THE BODY ; ATLAS SWING ; BACK LUNGE KICK ; BORROWER SQ ; BOX DROP TO SQ ; BOX JUMP STICK
AF	69	ACT BEAST ; ACT CRAB ; BEAR SQ ; BEAR WALK ; BEAST ; BEAST BIRD DOG ; BEAST POSITION ; BEAST S TOUCH
BL	31	BL ADV TUCK PRONE ; BL ADV TUCK PRONE PULL UP ; BL ADV TUCK SUPINE ; BL ASSISTED ZANETTI STRADDLE ; BL FULL PRONE ; BL FULL PULL UP ; BL FULL SUPINE ; BL HALF LAYOUT PULL UP
BRIDGE	23	ACT CRAB 1-1 ; CAT COW ; COBRA STRETCH ; ELBOW BRIDGE ; ELBOW BRIDGE ONE LEG ; FULL BRIDGE ; FULL BRIDGE ONE ARM ; FULL BRIDGE ONE LEG
DS	17	DP ; DP ASSISTED ; DP FULL ROM ; DP FULL ROM W ; DP ON BOX ; DP PARCIAL ; DP PULSE W ; DP SHUFFLE JUMP
FL	84	BOAT FULL ; BOAT KNEE TUCK ; BOAT STR ; BOAT TO INV TUCK ; BOAT TO INV. FULL ; BOAT TUCK ; DF ADV TUCK ; DF FULL
FLR	27	BA FL ADV TUCK ; BA FL FULL ; BA FL HALF LAYOUT ; BA FL STRADDLE ; BA FL SUPER ADV ; BA FL TUCK ; BA FL WIDE ADV TUCK ; BA FL WIDE HALF LAYOUT
games	1	HIGH SKIPPING
HD/ID	31	ARCHER DIP RINGS ; ARCHER DIPS ASSISTED RINGS ; ARCHER SUPINE DIP RINGS ; BULGARIAN DIP P-BARS ; BULGARIAN DIP RINGS ; DIP ASSISTED P-BARS ; DIP P-BARS ; DIP SINGLE BAR
HR	12	BOTE ESPINAL ; BOTE LATERAL ; ESPINAL 360 ; ESPINAL A 1 ; ESPINAL A 1 TORSION ; ESPINAL CAJON ; ESPINAL JEFFERSON ; ESPINAL TORSION
HS	59	45 WALL HS ; ANGELS AND DEMONS ; ARIETES KNEE ; BOAT FULL ROCK ; BOAT TUCK ROCK ; BUTCHER BOX ; BUTCHER BOX STRETCH ; CONEJITO
HSPU	50	BOX HSPU KNEE ; BOX P.U 90 PIKE ; BOX P.U DEEP PIKE ; BOX P.U PIKE ; BOX WIDE P.U 90 PIKE ; BOX WIDE P.U DEEP PIKE ; BOX WIDE P.U PIKE ; HS TO L-SIT
HT	43	DEADLIFT RAISED TOES ; DEADLIFT RAISED TOES OL ; HT ; HT EXP OL ; HT EXP OL W ; HT EXP SHUFFLE ; HT KICK ; HT L. ON BOX
L	19	BACK LS ; BACK LS ASSISTED ; BULGARIAN LUNGE ; BULGARIAN LUNGE ASSISTED ; BULGARIAN LUNGE JUMP ; BULGARIAN LUNGE W ; DEEP LS ; DEEP LS W
MN/RP	40	3D L-SIT ; ELBOW REVERSE PLANK ; I-SIT ; KNEE PLANK WRIST PUSH ; L-SIT ; L-SIT 1-1 TUCK STR ; L-SIT DOUBLE EXTENSION STR ; L-SIT LIFTS TO V-SIT
MU	47	ASSISTED KIP MU RACK ; ASSISTED MU TRANSITION RACK ; BACK ROLL RINGS ; BOTTOM DIP RACK ; FALSE GRIP BA MID FLYS VERTICAL ; FALSE GRIP BA MID VERTICAL ; FALSE GRIP BA TOP FLYS VERTICAL ; FALSE GRIP BA TOP VERTICAL
NC	36	CALF RAISES ; CALF RAISES O.L ; CALF RAISES O.L W ; CALF RAISES W ; DEADLIFT ; DEADLIFT OL ASSISTED ; DEADLIFT OL W ; DEADLIFT PULSE OL W
OAP	81	ARCHER PL.UP ASSIST ; ARCHER PL.UP RACK ; BULGARIAN PL.UP L-SIT ; BULGARIAN PL.UP RACK ; CH.UP ASSIST ; CH.UP ASSISTED ; CH.UP EXPLOSIVE L-SIT ; CH.UP L-SIT
OAPU	77	COBRA PUSH UP ; DEEP P.U KNEE ; OA TABLE ; OAPU KNEE ; OAPU STRADDLE ; OAPU90 FINGER ASSIST ; OAPU90 STRADDLE ; OAPUDEEP FINGER ASSIST
OAR	18	ROW ARCHER HORIZONTAL ; ROW ARCHER INCL ; ROW BULGARO ; ROW BULGARO HORIZONTAL ; ROW DECLINED ; ROW HORIZONTAL ; ROW HORZONTAL ; ROW INCLINED
PHS	47	CROW FLOOR ; CROW PRESS TO HS FLOOR ; CROW S.A FLOOR ; CROW S.A TO B.A PHS FLOOR ; CROW TO HEADSTAND FLOOR ; FLOATY PIKE TO HS PRESS ; FROG FLOOR ; FROG PRESS TO HS FLOOR
PIKE	20	BOX PIKE HANG ; BOX PIKE SQUAT ; BUTCHER FLOOR STRETCH ; DEFICIT SITTED PIKE WEIGHTED ; HANGING TOE ON BAR PIKE ; HEAD TO TOE CROSSED ELBOW ; HEAD TO TOE OL PIKE ; HEAD TO TOE OL PIKE HEIGHT
PL	57	ADV TUCK PL ; ADV TUCK PL ( PB ) ; ARIETES FLOOR ; BA ADV TUCK PL ; BA FULL PL ; BA PL TUCK ; BENT ARM ADV TUCK ; CASETA PL
PLPU	16	KNEE PU TOUCH ; P.U TO LEAN PSEUDO ; PLPU ADV TUCK ; PLPU ADV TUCK SA TO SUPER ADV BA ; PLPU ASSISTED FULL ; PLPU ASSISTED STR ; PLPU CASETA ; PLPU PSEUDO
PS	64	BORROWER SQUAT ; BOX DROP TO PS ; CLOSE SQUAT ; CLOSE SQUAT PARCIAL ; COSSACK SQUAT ; COSSACK SQUAT W ; CYCLIST PS ; CYCLIST PS PARTIAL
QC	18	QC ; QC ASSISTED ; QC FULL ROM ; QC FULL ROM W ; QC PARCIAL ; QC PARCIAL W ; QC W ; QUAD BOX
REVERSE HYPER	10	HYPEREXTENSION ; RH FULL ; RH HALF STR ; RH HALF STR TO STR ; RH STR ; RH STR OL ; RH STR. DONKEY KICK ; RH TUCK
SIDE PCK	21	AROUND THE WORLD WEIGHTED ; BENT PCK SIDE TWIST W. ; BENT PCK SIDE W. ; BENT SIDE PCK OL W. ; BENT SIDE PCK OL W. TWIST ; HORIZONTAL WINDMILL WEIGHTED ; OVERHEAD PCK SIDE ; OVERHEAD PCK WINDMILL
SPAGAT	39	90-90 GLUTE STRETCH ; ARCHER COUCH STRETCH KNEE SPAGAT ; ASSISTED SPAGAT DELTA ; ASSISTED SPAGAT OMEGA ; COUCH STRETCH ; COUCH STRETCH KNEE SPAGAT ; DEEP LUNGE HEEL UP ; DEEP LUNGE HEEL UP W
SS	22	APE REACH ; APE REACH ASSISTED ; CRAB SISSY ; HINDU SQ ; HINDU SQ + APE REACH ; HINDU SQ + APE REACH W ; HINDU SQ ASSISTED ; HINDU SQ FULL ROM
SU	33	DS STEP UP ; GENTLEMAN HIP MOB ; JUMP PRE TO BOX W ; LUNGE STEP UP W ; LUNGE TO STEP UP ; LUNGE TO STEP UP JUMP ; PQ ; PQ FULL ROM
TTB	134	1/2 WINDSHIELD OA PIKE ; 1/2 WINDSHIELD OA TUCK ; 1/2 WINDSHIELD PIKE ; 1/2 WINDSHIELD SUPINE PIKE ; ABS CRUNCH ; ABS HEEL TOUCH CRUNCH ; ABS HINGE FULL ; ABS HINGE STR
```

## Formatos (`formats`) con la cantidad de bloques de clase que los usan (`session_blocks`)

El método muestra solo los que tienen `usos_en_clase` mayor a 0. La descripción es la que ya ve el alumno en Entrenar: hay que corregir tildes y voseo (sin cambiar el sentido).

```tsv
id	name	type	usos_en_clase	description
10	Cluster	Technical	1279	Grupos cortos de repeticiones con pausas entre cada grupo
25	For Time		1215	Completa todos los ejercicios lo mas rapido posible
2	AMRAP	Time-based	989	Completa tantas rondas como puedas en el tiempo asignado
28	I Go, You Go		787	Un companero trabaja mientras el otro descansa, van alternando
23	For Quality	Technical	712	Enfocate en la calidad del movimiento, no en la velocidad
11	Complex	Technical	670	Ejercicios encadenados sin soltar la barra
34	Open Style	Hybrid	583	Formato abierto estilo competencia con estandares de movimiento
16	EMOM	Time-based	554	Un ejercicio por minuto, el tiempo restante es descanso
3	AMRAP Series	Time-based	549	Varias rondas de AMRAP con descanso entre cada una
1	Accumulate X	Volume-based	511	Acumula el volumen total indicado a tu propio ritmo
7	Buy-in / Cash-out	Structure-based	511	Empieza y termina con un ejercicio especifico, el trabajo va en el medio
49	Combos	Technical	434	Combo de ejercicios encadenados sin descanso, rondas y reps editables
29	Interval Training	Time-based	377	Intervalos de trabajo y descanso con duracion configurable
38	Tabata	Time-based	255	20 segundos de trabajo maximo, 10 de descanso, 8 rondas
35	Pyramid	Volume-based	222	Las repeticiones suben hasta un pico y luego bajan
12	Couplet	Structure-based	205	Dos ejercicios que se alternan por rondas
8	Chipper	Volume-based	188	Lista larga de ejercicios, se completan uno tras otro sin repetir
42	Time Cap	Time-based	181	Completa el trabajo dentro del limite de tiempo establecido
9	Circuito cooperativo		170	Circuito grupal donde cada persona rota de estacion
19	Flow Guiado	Technical	167	Secuencia guiada de movimientos continuos sin pausa
50	Stretching	Technical	138	Bloque de estiramiento / movilidad guiada, sin prescripcion de reps
37	Singlet	Structure-based	119	Un solo ejercicio trabajado en multiples series
14	Death By Unbroken	Volume-based	110	Cada minuto agregas una repeticion sin cortar, hasta fallar
32	Ladder corta	Volume-based	92	Escalera rapida con pocas repeticiones por escalon
18	Every X Seconds	Time-based	81	Un ejercicio cada X segundos, descansas lo que te sobre
41	Tempo Sets	Technical	81	Series con velocidad controlada para maximizar tension muscular
24	For Tech	Technical	72	Practica tecnica con carga liviana y atencion al detalle
44	Rounds for Time		60	Completa rondas lo mas rapido posible
22	For Max (Tiempo)	Time-based	55	Busca sostener el ejercicio la mayor cantidad de tiempo
30	Ladder	Volume-based	54	Las repeticiones suben o bajan con cada ronda
6	Broken Ladder	Hybrid	51	Escalera con cambios de direccion: sube, baja, y vuelve a subir
31	Ladder Block	Volume-based	40	Escalera de repeticiones agrupada en bloques
45	Unbroken Reps	Technical	32	Realiza todas las repeticiones sin parar
20	For Max (Carga)	Volume-based	16	Busca el maximo peso posible en el ejercicio
43	Triplet	Structure-based	5	Tres ejercicios que se alternan por rondas
17	EMOM + For Time	Hybrid	4	Combina EMOM con un segmento final contrarreloj
47	Acropolis	Structure-based	0	Estructura en fases progresivas, cada una mas desafiante
4	Benchmark	Structure-based	0	Workout clasico con estandar de rendimiento conocido
5	Benchmark WOD	Structure-based	0	Workout clasico con nombre propio de la comunidad
13	Death By	Volume-based	0	Cada minuto agregas una repeticion hasta que no puedas completar en el minuto
15	Drop Set	Hybrid	0	Series con peso decreciente hasta el fallo
21	For Max (Reps)	Volume-based	0	Busca la mayor cantidad de repeticiones posibles
48	games	technical	0	Juegos / warmup libre: reps, tiempo y rondas opcionales
26	Hero WOD	Structure-based	0	Workout en honor a un heroe, generalmente largo e intenso
27	HIIT	Time-based	0	Intervalos de trabajo y descanso alternados
33	On the 2:00 / 3:00	Time-based	0	Un ejercicio cada 2 o 3 minutos, descansas lo que sobre
36	Rest-Pause	Hybrid	0	Series cortas con micro-descansos para acumular mas volumen
39	Task Priority		0	Prioriza completar las tareas asignadas sin importar el tiempo
40	Task Priority vs Time Priority	Hybrid	0	Elige entre completar el trabajo o correr contra el reloj
46	Wave Loading	Hybrid	0	Series con carga que sube y baja en oleadas progresivas
```
