-- Migration 0393: El metodo, lineas de las rutas y formatos corregidos
-- Fase 228 (entrega E8, F-03, T-25): la columna routes.description con una sola
-- linea de que trabaja cada ruta, un mismo texto para Entrenar y para El metodo.
--
-- Tres cosas, en este orden:
--   1. routes suma la columna description VARCHAR(255) NULL.
--   2. Las 31 rutas de El Templo (tenant 1) reciben su linea, por codigo.
--      Valor absoluto: correrla dos veces deja lo mismo.
--   3. Veintidos formatos usados en clase corrigen tildes y voseo en su
--      description. Cada UPDATE exige que el texto siga siendo el viejo exacto,
--      asi que lo que el staff ya haya editado no se pisa.
--
-- NO toca el nombre visible de las rutas: el arbol de fuerza de todos los alumnos usa
-- ese nombre con el codigo de respaldo, y cargarlo cambiaria lo que ven
-- tambien con la app vieja. Los nombres de HT, NC y QC los pone la app solo en
-- El metodo.
--
-- Solo agrega una columna y actualiza filas que ya existen. Todo filtra por tenant_id = 1.
--
-- Hand-written: nunca drizzle-kit push/migrate, la tabla _migrations es la
-- unica fuente de verdad. Cero datos de prueba (staging y prod comparten
-- servidor MySQL). Los textos son BORRADOR hasta que Franco los revise.
--
-- Un comentario SQL NUNCA debe contener el separador de statements, el
-- runner parte los statements crudos primero y recien despues borra los
-- comentarios de doble guion.

ALTER TABLE `routes` ADD COLUMN `description` VARCHAR(255) NULL;
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Sostenés el cuerpo horizontal colgado de la barra, boca abajo, con la fuerza de hombros y espalda.' WHERE `tenant_id` = 1 AND `code` = 'BL';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Sentadillas a una pierna con la otra cruzada por detrás: fuerza y equilibrio de piernas y cadera.' WHERE `tenant_id` = 1 AND `code` = 'DS';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Sostenés el cuerpo horizontal colgado de la barra, boca arriba, con espalda y abdomen.' WHERE `tenant_id` = 1 AND `code` = 'FL';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Remás hacia la barra con el cuerpo horizontal: espalda y brazos tirando juntos.' WHERE `tenant_id` = 1 AND `code` = 'FLR';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Bajás y subís apoyado en paralelas o anillas: pecho, hombros y la parte de atrás del brazo.' WHERE `tenant_id` = 1 AND `code` = 'HD/ID';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Flexiones cabeza abajo, del cajón a la vertical: hombros y brazos empujando.' WHERE `tenant_id` = 1 AND `code` = 'HSPU';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Elevás la cadera con la espalda apoyada: glúteos y la parte de atrás de las piernas.' WHERE `tenant_id` = 1 AND `code` = 'HT';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Estocadas hacia adelante y hacia atrás: piernas, glúteos y equilibrio en cada paso.' WHERE `tenant_id` = 1 AND `code` = 'L';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Sostenés el cuerpo en el aire apoyado en las manos, con las piernas al frente: abdomen, hombros y brazos.' WHERE `tenant_id` = 1 AND `code` = 'MN/RP';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Pasás de estar colgado a quedar arriba de la barra o las anillas: tirar y empujar en un solo movimiento.' WHERE `tenant_id` = 1 AND `code` = 'MU';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'La parte de atrás de las piernas, de los gemelos a la cadera, con y sin peso.' WHERE `tenant_id` = 1 AND `code` = 'NC';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Dominadas, de las asistidas hasta las de un brazo: espalda y brazos tirando.' WHERE `tenant_id` = 1 AND `code` = 'OAP';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Flexiones, de las de rodillas hasta las de un brazo: pecho, brazos y abdomen firme.' WHERE `tenant_id` = 1 AND `code` = 'OAPU';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Remos con el cuerpo inclinado u horizontal, hasta los de un brazo: espalda y brazos.' WHERE `tenant_id` = 1 AND `code` = 'OAR';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Subís a la vertical desde el piso con control, sin saltar: hombros, abdomen y equilibrio.' WHERE `tenant_id` = 1 AND `code` = 'PHS';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Sostenés el cuerpo en el aire, paralelo al piso, solo con las manos: hombros, brazos y abdomen.' WHERE `tenant_id` = 1 AND `code` = 'PL';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Flexiones con el peso adelantado sobre las manos: hombros, pecho y brazos.' WHERE `tenant_id` = 1 AND `code` = 'PLPU';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Sentadillas, de las de dos piernas hasta las de una sola: fuerza, movilidad y equilibrio.' WHERE `tenant_id` = 1 AND `code` = 'PS';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'El frente del muslo, con la rodilla como bisagra, con y sin peso.' WHERE `tenant_id` = 1 AND `code` = 'QC';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Boca abajo, elevás las piernas desde la cadera: glúteos y la parte baja de la espalda.' WHERE `tenant_id` = 1 AND `code` = 'REVERSE HYPER';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Con las piernas abiertas te inclinás hacia los costados: flexibilidad de cadera y del costado del tronco.' WHERE `tenant_id` = 1 AND `code` = 'SIDE PCK';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Sentadillas con las rodillas hacia adelante y el cuerpo hacia atrás: el frente del muslo.' WHERE `tenant_id` = 1 AND `code` = 'SS';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Subís a un cajón con una pierna: fuerza de piernas y glúteos, paso a paso.' WHERE `tenant_id` = 1 AND `code` = 'SU';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Abdominales en el piso y colgado de la barra, hasta llevar los pies a la barra.' WHERE `tenant_id` = 1 AND `code` = 'TTB';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Movimientos en cuatro apoyos inspirados en animales: coordinación, movilidad y fuerza de todo el cuerpo.' WHERE `tenant_id` = 1 AND `code` = 'AF';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Arcos con la espalda, del puente en el piso al completo: movilidad de columna y hombros.' WHERE `tenant_id` = 1 AND `code` = 'BRIDGE';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Todo el cuerpo en un mismo bloque, con ejercicios de todas las rutas.' WHERE `tenant_id` = 1 AND `code` = 'FB';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'La zona media firme: espalda baja y costados del tronco, boca abajo y de costado.' WHERE `tenant_id` = 1 AND `code` = 'HR';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'La vertical sobre las manos, de la pared al equilibrio libre.' WHERE `tenant_id` = 1 AND `code` = 'HS';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Flexibilidad de la parte de atrás de las piernas, cerrando el cuerpo con las piernas juntas.' WHERE `tenant_id` = 1 AND `code` = 'PIKE';
--> statement-breakpoint
UPDATE `routes` SET `description` = 'Movilidad de cadera y piernas para abrir hacia el split.' WHERE `tenant_id` = 1 AND `code` = 'SPAGAT';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Completá todos los ejercicios lo más rápido posible' WHERE `tenant_id` = 1 AND `name` = 'For Time' AND `description` = 'Completa todos los ejercicios lo mas rapido posible';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Un compañero trabaja mientras el otro descansa, van alternando' WHERE `tenant_id` = 1 AND `name` = 'I Go, You Go' AND `description` = 'Un companero trabaja mientras el otro descansa, van alternando';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Formato abierto estilo competencia con estándares de movimiento' WHERE `tenant_id` = 1 AND `name` = 'Open Style' AND `description` = 'Formato abierto estilo competencia con estandares de movimiento';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Acumulá el volumen total indicado a tu propio ritmo' WHERE `tenant_id` = 1 AND `name` = 'Accumulate X' AND `description` = 'Acumula el volumen total indicado a tu propio ritmo';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Empezá y terminá con un ejercicio específico, el trabajo va en el medio' WHERE `tenant_id` = 1 AND `name` = 'Buy-in / Cash-out' AND `description` = 'Empieza y termina con un ejercicio especifico, el trabajo va en el medio';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Intervalos de trabajo y descanso con duración configurable' WHERE `tenant_id` = 1 AND `name` = 'Interval Training' AND `description` = 'Intervalos de trabajo y descanso con duracion configurable';
--> statement-breakpoint
UPDATE `formats` SET `description` = '20 segundos de trabajo máximo, 10 de descanso, 8 rondas' WHERE `tenant_id` = 1 AND `name` = 'Tabata' AND `description` = '20 segundos de trabajo maximo, 10 de descanso, 8 rondas';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Completá el trabajo dentro del límite de tiempo establecido' WHERE `tenant_id` = 1 AND `name` = 'Time Cap' AND `description` = 'Completa el trabajo dentro del limite de tiempo establecido';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Circuito grupal donde cada persona rota de estación' WHERE `tenant_id` = 1 AND `name` = 'Circuito cooperativo' AND `description` = 'Circuito grupal donde cada persona rota de estacion';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Un solo ejercicio trabajado en múltiples series' WHERE `tenant_id` = 1 AND `name` = 'Singlet' AND `description` = 'Un solo ejercicio trabajado en multiples series';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Cada minuto agregás una repetición sin cortar, hasta fallar' WHERE `tenant_id` = 1 AND `name` = 'Death By Unbroken' AND `description` = 'Cada minuto agregas una repeticion sin cortar, hasta fallar';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Escalera rápida con pocas repeticiones por escalón' WHERE `tenant_id` = 1 AND `name` = 'Ladder corta' AND `description` = 'Escalera rapida con pocas repeticiones por escalon';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Un ejercicio cada X segundos, descansás lo que te sobre' WHERE `tenant_id` = 1 AND `name` = 'Every X Seconds' AND `description` = 'Un ejercicio cada X segundos, descansas lo que te sobre';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Series con velocidad controlada para maximizar tensión muscular' WHERE `tenant_id` = 1 AND `name` = 'Tempo Sets' AND `description` = 'Series con velocidad controlada para maximizar tension muscular';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Práctica técnica con carga liviana y atención al detalle' WHERE `tenant_id` = 1 AND `name` = 'For Tech' AND `description` = 'Practica tecnica con carga liviana y atencion al detalle';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Completá rondas lo más rápido posible' WHERE `tenant_id` = 1 AND `name` = 'Rounds for Time' AND `description` = 'Completa rondas lo mas rapido posible';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Buscá sostener el ejercicio la mayor cantidad de tiempo' WHERE `tenant_id` = 1 AND `name` = 'For Max (Tiempo)' AND `description` = 'Busca sostener el ejercicio la mayor cantidad de tiempo';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Escalera con cambios de dirección: sube, baja, y vuelve a subir' WHERE `tenant_id` = 1 AND `name` = 'Broken Ladder' AND `description` = 'Escalera con cambios de direccion: sube, baja, y vuelve a subir';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Realizá todas las repeticiones sin parar' WHERE `tenant_id` = 1 AND `name` = 'Unbroken Reps' AND `description` = 'Realiza todas las repeticiones sin parar';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Buscá el máximo peso posible en el ejercicio' WHERE `tenant_id` = 1 AND `name` = 'For Max (Carga)' AND `description` = 'Busca el maximo peso posible en el ejercicio';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Completá tantas rondas como puedas en el tiempo asignado' WHERE `tenant_id` = 1 AND `name` = 'AMRAP' AND `description` = 'Completa tantas rondas como puedas en el tiempo asignado';
--> statement-breakpoint
UPDATE `formats` SET `description` = 'Bloque de estiramiento / movilidad guiada, sin prescripción de reps' WHERE `tenant_id` = 1 AND `name` = 'Stretching' AND `description` = 'Bloque de estiramiento / movilidad guiada, sin prescripcion de reps';
